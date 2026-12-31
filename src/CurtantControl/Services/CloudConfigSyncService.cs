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
    public const string DefaultWorkerUrl = "https://curtant-control.123clickphoto.vn";
    public const string LegacyDefaultWorkerUrl = "https://razr-config-hub.trungvu0128.workers.dev";
    public string WorkerUrl { get; set; } = DefaultWorkerUrl;
    public bool AutoSyncOnStartup { get; set; }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(WorkerUrl);
}

public sealed record CloudSyncResult(
    int CatalogVersion,
    int PaletteCount,
    int Razr2OptionCount,
    int DownloadedImages,
    IReadOnlyList<string>? PreservedItems = null);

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
    private readonly IRazr3ConfigurationStore _razr3Store;

    public CloudConfigSyncService(
        HttpClient? httpClient = null,
        string? settingsPath = null,
        string? appDirectory = null,
        ICurtainPaletteStore? paletteStore = null,
        IRazr3ConfigurationStore? razr3Store = null)
    {
        _http = httpClient ?? new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
        _settingsPath = settingsPath ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "CurtantControl", "cloud-sync.json");
        _appDirectory = appDirectory ?? AppContext.BaseDirectory;
        _paletteStore = paletteStore ?? new CurtainPaletteStore(Path.Combine(_appDirectory, "colors.json"));
        _razr3Store = razr3Store ?? new Razr3ConfigurationStore();
    }

    public CloudSyncSettings LoadSettings()
    {
        if (!File.Exists(_settingsPath)) return new CloudSyncSettings();
        var raw = File.ReadAllText(_settingsPath);
        using var doc = JsonDocument.Parse(raw);
        var root = doc.RootElement;
        var workerUrl = TryGetString(root, "WorkerUrl") ?? CloudSyncSettings.DefaultWorkerUrl;
        var trimmedUrl = workerUrl.Trim().TrimEnd('/');
        if (string.IsNullOrWhiteSpace(trimmedUrl) ||
            trimmedUrl.Equals(CloudSyncSettings.LegacyDefaultWorkerUrl, StringComparison.OrdinalIgnoreCase))
        {
            workerUrl = CloudSyncSettings.DefaultWorkerUrl;
        }
        var autoSync = root.TryGetProperty("AutoSyncOnStartup", out var autoElem) &&
                       autoElem.ValueKind == JsonValueKind.True;
        return new CloudSyncSettings
        {
            WorkerUrl = workerUrl,
            AutoSyncOnStartup = autoSync
        };
    }

    public void SaveSettings(CloudSyncSettings settings)
    {
        var normalized = new CloudSyncSettings
        {
            WorkerUrl = settings.WorkerUrl.Trim().TrimEnd('/'),
            AutoSyncOnStartup = settings.AutoSyncOnStartup
        };
        if (!string.IsNullOrEmpty(normalized.WorkerUrl)) ValidateWorkerUri(normalized.WorkerUrl);
        WriteAtomicText(_settingsPath, JsonSerializer.Serialize(normalized, JsonOptions) + "\n");
    }

    public async Task<CloudSyncResult> SyncAsync(CloudSyncSettings settings, CancellationToken cancellationToken)
    {
        var workerUrl = settings.WorkerUrl.Trim().TrimEnd('/');
        var baseUri = ValidateWorkerUri(workerUrl);

        var bundleUri = new Uri(baseUri, "/api/catalog/bundle");
        using var request = new HttpRequestMessage(HttpMethod.Get, bundleUri);
        request.Headers.UserAgent.ParseAdd("CurtantControl/1.0");

        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken)
            .ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
            throw new InvalidDataException($"Cloudflare returned HTTP {(int)response.StatusCode}. Check Worker URL.");

        var rawBytes = await ReadBoundedAsync(response.Content, MaxBundleBytes, cancellationToken).ConfigureAwait(false);
        using var doc = JsonDocument.Parse(rawBytes);
        var root = doc.RootElement;
        var catalogVersion = root.TryGetProperty("catalog", out var catElem) &&
                             catElem.TryGetProperty("version", out var verElem)
            ? verElem.GetInt32()
            : 1;
        var piFiles = root.GetProperty("piFiles");
        var downloadedImages = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        // 1. Parse & localize incoming color options, merging into local colors.json.
        // Local FixedBackground, Slots, RelayOrderFrontToBack, ReverseRelayAssignments stay untouched!
        var colorsNode = piFiles.GetProperty("colors.json");
        var incomingColors = JsonSerializer.Deserialize<CurtainColorPreset[]>(
            colorsNode.GetProperty("Colors").GetRawText(), JsonOptions)
            ?? throw new InvalidDataException("Cloud bundle missing colors.json Colors array.");
        if (incomingColors.Length == 0)
            throw new InvalidDataException("Cloud colors.json contains no color options.");

        var localizedColors = new List<CurtainColorPreset>(incomingColors.Length);
        var incomingKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var preset in incomingColors)
        {
            if (!incomingKeys.Add(preset.Key))
                throw new InvalidDataException($"Duplicate color key '{preset.Key}' in cloud colors.json.");
            var localPath = await LocalizeImageAsync(baseUri, preset.PreviewImage, downloadedImages, cancellationToken)
                .ConfigureAwait(false);
            localizedColors.Add(preset with { PreviewImage = localPath });
        }

        var existingPalette = SafeLoadExistingPalette() ?? new CurtainPalette();
        var requiredLocalKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            existingPalette.FixedBackground
        };
        if (existingPalette.Slots is not null)
        {
            foreach (var s in existingPalette.Slots) requiredLocalKeys.Add(s);
        }
        try
        {
            foreach (var k in _razr3Store.Load().GetColorKeys()) requiredLocalKeys.Add(k);
        }
        catch (Exception)
        {
            // Keep syncing colors even if razr3.json cannot be read.
        }

        var preservedItems = new List<string>();
        // Preserve any locally-assigned color entry that was removed on the cloud so local slots remain valid.
        foreach (var existing in existingPalette.Colors)
        {
            if (requiredLocalKeys.Contains(existing.Key) && !incomingKeys.Contains(existing.Key))
            {
                localizedColors.Add(existing);
                preservedItems.Add(existing.Name);
            }
        }

        var mergedPalette = new CurtainPalette
        {
            Colors = localizedColors.ToArray(),
            FixedBackground = existingPalette.FixedBackground,
            Slots = existingPalette.Slots ?? new CurtainPalette().Slots,
            RelayOrderFrontToBack = existingPalette.RelayOrderFrontToBack,
            ReverseRelayAssignments = existingPalette.ReverseRelayAssignments
        };
        mergedPalette.Validate();

        // 2. Parse & localize razr2-options.json (never overwrite razr.json Position1/Position2 or motor calibration!)
        var incomingOptions = JsonSerializer.Deserialize<CameraNameColor[]>(
            piFiles.GetProperty("razr2-options.json").GetRawText(), JsonOptions)
            ?? throw new InvalidDataException("Cloud bundle missing razr2-options.json.");
        if (incomingOptions.Length == 0)
            throw new InvalidDataException("Cloud razr2-options.json contains no options.");

        var localizedOptions = new List<CameraNameColor>(incomingOptions.Length);
        var incomingOptionNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var option in incomingOptions)
        {
            incomingOptionNames.Add(option.Name.Trim());
            var localPath = await LocalizeImageAsync(baseUri, option.PreviewImage, downloadedImages, cancellationToken)
                .ConfigureAwait(false);
            localizedOptions.Add(option with { PreviewImage = localPath });
        }

        var razr2OptionsPath = Path.Combine(_appDirectory, "razr2-options.json");
        var assignedRazr2Names = LoadAssignedRazr2Names();
        if (assignedRazr2Names.Count > 0)
        {
            foreach (var existing in SafeLoadExistingRazr2Options(razr2OptionsPath))
            {
                var name = existing.Name.Trim();
                if (assignedRazr2Names.Contains(name) && !incomingOptionNames.Contains(name))
                {
                    localizedOptions.Add(existing);
                    incomingOptionNames.Add(name);
                    preservedItems.Add($"Razr II: {name}");
                }
            }
        }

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

        // Commit option catalogs only after all downloads and validations succeed.
        _paletteStore.Save(mergedPalette);
        WriteAtomicText(razr2OptionsPath, tempOptionsJson);

        return new CloudSyncResult(
            catalogVersion,
            mergedPalette.Colors.Length,
            localizedOptions.Count,
            downloadedImages.Count,
            preservedItems);
    }

    private HashSet<string> LoadAssignedRazr2Names()
    {
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var razrPath = Path.Combine(_appDirectory, "razr.json");
        if (!File.Exists(razrPath)) return names;
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(razrPath));
            var p1 = TryGetString(doc.RootElement, "Position1Name");
            var p2 = TryGetString(doc.RootElement, "Position2Name");
            if (!string.IsNullOrWhiteSpace(p1)) names.Add(p1.Trim());
            if (!string.IsNullOrWhiteSpace(p2)) names.Add(p2.Trim());
        }
        catch (Exception)
        {
            // Keep syncing even if razr.json cannot be read.
        }
        return names;
    }

    private static IReadOnlyList<CameraNameColor> SafeLoadExistingRazr2Options(string path)
    {
        if (!File.Exists(path)) return Array.Empty<CameraNameColor>();
        try { return CameraPositionNameCatalog.LoadOptions(path); }
        catch (Exception) { return Array.Empty<CameraNameColor>(); }
    }

    private CurtainPalette? SafeLoadExistingPalette()
    {
        try { return _paletteStore.Load(); }
        catch (Exception) { return null; }
    }

    private static string? TryGetString(JsonElement element, string propertyName)
    {
        foreach (var prop in element.EnumerateObject())
        {
            if (prop.Name.Equals(propertyName, StringComparison.OrdinalIgnoreCase) &&
                prop.Value.ValueKind == JsonValueKind.String)
            {
                return prop.Value.GetString();
            }
        }
        return null;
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
