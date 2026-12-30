using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace CurtantControl.Services;

public sealed record CloudSyncSettings
{
    public const string DefaultWorkerUrl = "https://razr-config-hub.trungvu0128.workers.dev";
    public string WorkerUrl { get; set; } = DefaultWorkerUrl;
    public string StoreSlug { get; set; } = "";
    public string StoreApiKey { get; set; } = "";
    public bool AutoSyncOnStartup { get; set; }

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(WorkerUrl) &&
        !string.IsNullOrWhiteSpace(StoreSlug) &&
        !string.IsNullOrWhiteSpace(StoreApiKey);
}

public sealed record CloudSyncResult(
    string StoreName,
    int StoreVersion,
    int PaletteCount,
    int Razr2OptionCount,
    int DownloadedImages);

public interface ICloudConfigSyncService
{
    CloudSyncSettings LoadSettings();
    void SaveSettings(CloudSyncSettings settings);
    Task<CloudSyncResult> SyncAsync(CloudSyncSettings settings, CancellationToken cancellationToken);
}

public sealed class NoCloudConfigSyncService : ICloudConfigSyncService
{
    private CloudSyncSettings _settings = new();
    public CloudSyncSettings LoadSettings() => _settings with { };
    public void SaveSettings(CloudSyncSettings settings) => _settings = settings with { };
    public Task<CloudSyncResult> SyncAsync(CloudSyncSettings settings, CancellationToken cancellationToken) =>
        throw new InvalidOperationException("Cloud sync is not configured in this host.");
}

public sealed class CloudConfigSyncService : ICloudConfigSyncService
{
    private const int MaxImageBytes = 3 * 1024 * 1024;
    private const int MaxBundleBytes = 2 * 1024 * 1024;
    private static readonly Regex SafeSlug = new("^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$", RegexOptions.Compiled);
    private static readonly Regex SafeMediaFile = new("^[a-zA-Z0-9._-]+$", RegexOptions.Compiled);

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        WriteIndented = true
    };

    private readonly HttpClient _http;
    private readonly string _settingsPath;
    private readonly string _appDirectory;
    private readonly ICurtainPaletteStore _paletteStore;
    private readonly IRazrConfigurationStore _razrStore;
    private readonly IRazr3ConfigurationStore _razr3Store;
    private readonly bool _ownsHttp;

    public CloudConfigSyncService(
        HttpClient? httpClient = null,
        string? settingsPath = null,
        string? appDirectory = null,
        ICurtainPaletteStore? paletteStore = null,
        IRazrConfigurationStore? razrStore = null,
        IRazr3ConfigurationStore? razr3Store = null)
    {
        _ownsHttp = httpClient is null;
        _http = httpClient ?? new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
        _settingsPath = settingsPath ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "CurtantControl", "cloud-sync.json");
        _appDirectory = appDirectory ?? AppContext.BaseDirectory;
        _paletteStore = paletteStore ?? new CurtainPaletteStore(Path.Combine(_appDirectory, "colors.json"));
        _razrStore = razrStore ?? new RazrConfigurationStore();
        _razr3Store = razr3Store ?? new Razr3ConfigurationStore();
    }

    public CloudSyncSettings LoadSettings()
    {
        if (!File.Exists(_settingsPath)) return new CloudSyncSettings();
        var loaded = JsonSerializer.Deserialize<CloudSyncSettings>(File.ReadAllText(_settingsPath), JsonOptions);
        if (loaded is null) return new CloudSyncSettings();
        if (string.IsNullOrWhiteSpace(loaded.WorkerUrl)) loaded.WorkerUrl = CloudSyncSettings.DefaultWorkerUrl;
        return loaded;
    }

    public void SaveSettings(CloudSyncSettings settings)
    {
        var normalized = new CloudSyncSettings
        {
            WorkerUrl = settings.WorkerUrl.Trim().TrimEnd('/'),
            StoreSlug = settings.StoreSlug.Trim().ToLowerInvariant(),
            StoreApiKey = settings.StoreApiKey.Trim(),
            AutoSyncOnStartup = settings.AutoSyncOnStartup
        };
        if (!string.IsNullOrEmpty(normalized.WorkerUrl)) ValidateWorkerUri(normalized.WorkerUrl);
        WriteAtomicText(_settingsPath, JsonSerializer.Serialize(normalized, JsonOptions) + "\n");
    }

    public async Task<CloudSyncResult> SyncAsync(CloudSyncSettings settings, CancellationToken cancellationToken)
    {
        var workerUrl = settings.WorkerUrl.Trim().TrimEnd('/');
        var slug = settings.StoreSlug.Trim().ToLowerInvariant();
        var apiKey = settings.StoreApiKey.Trim();
        var baseUri = ValidateWorkerUri(workerUrl);
        if (!SafeSlug.IsMatch(slug))
            throw new InvalidDataException("Store slug must contain lowercase letters, digits, and hyphens (3–48 chars).");
        if (string.IsNullOrWhiteSpace(apiKey))
            throw new InvalidDataException("Enter the store API key (X-Store-Key).");

        var bundleUri = new Uri(baseUri, $"/api/stores/{Uri.EscapeDataString(slug)}/bundle");
        using var request = new HttpRequestMessage(HttpMethod.Get, bundleUri);
        request.Headers.UserAgent.ParseAdd("CurtantControl/1.0");
        request.Headers.Add("X-Store-Key", apiKey);

        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken)
            .ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
            throw new InvalidDataException($"Cloudflare returned HTTP {(int)response.StatusCode}. Check store slug and API key.");

        var rawBytes = await ReadBoundedAsync(response.Content, MaxBundleBytes, cancellationToken).ConfigureAwait(false);
        using var doc = JsonDocument.Parse(rawBytes);
        var root = doc.RootElement;
        var storeElem = root.GetProperty("store");
        var storeName = storeElem.GetProperty("name").GetString() ?? slug;
        var storeVersion = storeElem.TryGetProperty("version", out var verElem) ? verElem.GetInt32() : 1;
        var piFiles = root.GetProperty("piFiles");

        var downloadedImages = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        // 1. Parse & localize colors.json (Razr I + shared Razr 3 palette)
        var incomingPalette = JsonSerializer.Deserialize<CurtainPalette>(
            piFiles.GetProperty("colors.json").GetRawText(), JsonOptions)
            ?? throw new InvalidDataException("Cloud bundle missing colors.json.");
        incomingPalette.Validate();

        var existingPalette = SafeLoadExistingPalette();
        incomingPalette.RelayOrderFrontToBack = existingPalette?.RelayOrderFrontToBack;
        incomingPalette.ReverseRelayAssignments = existingPalette?.ReverseRelayAssignments ?? false;

        var localizedColors = new List<CurtainColorPreset>(incomingPalette.Colors.Length);
        foreach (var preset in incomingPalette.Colors)
        {
            var localPath = await LocalizeImageAsync(baseUri, preset.PreviewImage, downloadedImages, cancellationToken)
                .ConfigureAwait(false);
            localizedColors.Add(preset with { PreviewImage = localPath });
        }
        incomingPalette.Colors = localizedColors.ToArray();
        incomingPalette.Validate();

        // 2. Parse & localize razr2-options.json
        var incomingOptions = JsonSerializer.Deserialize<CameraNameColor[]>(
            piFiles.GetProperty("razr2-options.json").GetRawText(), JsonOptions)
            ?? throw new InvalidDataException("Cloud bundle missing razr2-options.json.");
        var localizedOptions = new List<CameraNameColor>(incomingOptions.Length);
        foreach (var option in incomingOptions)
        {
            var localPath = await LocalizeImageAsync(baseUri, option.PreviewImage, downloadedImages, cancellationToken)
                .ConfigureAwait(false);
            localizedOptions.Add(option with { PreviewImage = localPath });
        }

        // Validate options before writing any files to disk.
        var razr2OptionsPath = Path.Combine(_appDirectory, "razr2-options.json");
        var tempOptionsJson = JsonSerializer.Serialize(localizedOptions, JsonOptions) + "\n";
        var validationTemp = Path.Combine(Path.GetTempPath(), $"razr2-validate-{Guid.NewGuid():N}.json");
        try
        {
            File.WriteAllText(validationTemp, tempOptionsJson);
            _ = CameraPositionNameCatalog.LoadOptions(validationTemp);
        }
        finally
        {
            if (File.Exists(validationTemp)) File.Delete(validationTemp);
        }

        // 3. Merge presentation fields into razr.json (never overwrite hardware/motor calibration!)
        var razrPatch = piFiles.GetProperty("razr.json");
        var pos1 = razrPatch.GetProperty("Position1Name").GetString()?.Trim();
        var pos2 = razrPatch.GetProperty("Position2Name").GetString()?.Trim();
        var updatedRazr = _razrStore.Load().Copy();
        if (!string.IsNullOrWhiteSpace(pos1) && !string.IsNullOrWhiteSpace(pos2) &&
            !pos1.Equals(pos2, StringComparison.OrdinalIgnoreCase))
        {
            updatedRazr.Position1Name = pos1;
            updatedRazr.Position2Name = pos2;
        }

        // 4. Merge backdrop keys into razr3.json (never overwrite motor angles or simulation!)
        var r3Patch = piFiles.GetProperty("razr3.json");
        var updatedR3 = _razr3Store.Load() with
        {
            FixedColor = r3Patch.GetProperty("FixedColor").GetString()?.Trim() ?? "white",
            M1Color = r3Patch.GetProperty("M1Color").GetString()?.Trim() ?? "blue",
            M2Color = r3Patch.GetProperty("M2Color").GetString()?.Trim() ?? "green",
            M3Color = r3Patch.GetProperty("M3Color").GetString()?.Trim() ?? "purple",
            M4Color = r3Patch.GetProperty("M4Color").GetString()?.Trim() ?? "gray"
        };
        if (updatedR3.GetColorKeys().Any(k => !incomingPalette.Colors.Any(c => c.Key == k)))
            throw new InvalidDataException("RAZR 3 backdrop keys do not match the synced palette.");

        // Commit all 4 configs only after every validation and download succeeded.
        _paletteStore.Save(incomingPalette);
        WriteAtomicText(razr2OptionsPath, tempOptionsJson);
        _razrStore.Save(updatedRazr);
        _razr3Store.Save(updatedR3);

        return new CloudSyncResult(
            storeName,
            storeVersion,
            incomingPalette.Colors.Length,
            localizedOptions.Count,
            downloadedImages.Count);
    }

    private CurtainPalette? SafeLoadExistingPalette()
    {
        try { return _paletteStore.Load(); }
        catch (Exception) { return null; }
    }

    private async Task<string?> LocalizeImageAsync(
        Uri baseUri,
        string? imageRef,
        Dictionary<string, string> cache,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(imageRef)) return null;
        var trimmed = imageRef.Trim();
        if (!trimmed.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
            !trimmed.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            return trimmed;
        }
        if (cache.TryGetValue(trimmed, out var cached)) return cached;
        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var imageUri))
            return null;
        // Restrict image downloads to the configured Worker origin.
        if (!string.Equals(imageUri.Host, baseUri.Host, StringComparison.OrdinalIgnoreCase) ||
            imageUri.Port != baseUri.Port)
        {
            return null;
        }

        var fileName = Path.GetFileName(imageUri.AbsolutePath);
        if (!SafeMediaFile.IsMatch(fileName)) return null;
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        if (ext is not (".png" or ".jpg" or ".jpeg" or ".webp" or ".gif")) return null;

        using var req = new HttpRequestMessage(HttpMethod.Get, imageUri);
        req.Headers.UserAgent.ParseAdd("CurtantControl/1.0");
        using var resp = await _http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, cancellationToken)
            .ConfigureAwait(false);
        if (!resp.IsSuccessStatusCode)
            throw new InvalidDataException($"Could not download image {fileName} (HTTP {(int)resp.StatusCode}).");

        var bytes = await ReadBoundedAsync(resp.Content, MaxImageBytes, cancellationToken).ConfigureAwait(false);
        var targetFolder = Path.Combine(_appDirectory, "Backgrounds", "cloud");
        Directory.CreateDirectory(targetFolder);
        var destination = Path.Combine(targetFolder, fileName);
        WriteAtomicBytes(destination, bytes);

        var relative = $"Backgrounds/cloud/{fileName}";
        cache[trimmed] = relative;
        return relative;
    }

    private static Uri ValidateWorkerUri(string workerUrl)
    {
        if (!Uri.TryCreate(workerUrl, UriKind.Absolute, out var uri))
            throw new InvalidDataException("Worker URL must be a valid HTTPS URL.");
        var isLoopbackHttp = uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback;
        if (uri.Scheme != Uri.UriSchemeHttps && !isLoopbackHttp)
            throw new InvalidDataException("Worker URL must use HTTPS.");
        return new Uri(uri.GetLeftPart(UriPartial.Authority));
    }

    private static async Task<byte[]> ReadBoundedAsync(HttpContent content, int limit, CancellationToken cancellationToken)
    {
        using var stream = await content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
        using var buffer = new MemoryStream();
        var chunk = new byte[16384];
        int read;
        while ((read = await stream.ReadAsync(chunk, cancellationToken).ConfigureAwait(false)) > 0)
        {
            if (buffer.Length + read > limit)
                throw new InvalidDataException("Cloud response exceeded allowed size limit.");
            buffer.Write(chunk, 0, read);
        }
        return buffer.ToArray();
    }

    private static void WriteAtomicText(string path, string content) =>
        WriteAtomicBytes(path, System.Text.Encoding.UTF8.GetBytes(content));

    private static void WriteAtomicBytes(string path, byte[] bytes)
    {
        var full = Path.GetFullPath(path);
        Directory.CreateDirectory(Path.GetDirectoryName(full)!);
        var temp = full + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            using (var file = new FileStream(temp, FileMode.CreateNew, FileAccess.Write))
            {
                file.Write(bytes);
                file.Flush(flushToDisk: true);
            }
            File.Move(temp, full, overwrite: true);
        }
        finally
        {
            if (File.Exists(temp)) File.Delete(temp);
        }
    }
}
