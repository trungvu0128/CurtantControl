using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Avalonia.Media;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using CurtantControl.Services;

namespace CurtantControl.ViewModels;

public partial class MainViewModel
{
    private ICloudConfigSyncService _cloudSync = new NoCloudConfigSyncService();
    private CancellationTokenSource? _cloudSyncCancellation;
    private Task? _startupCloudSyncTask;

    [ObservableProperty] public partial bool IsCloudSyncTabActive { get; set; }
    [ObservableProperty] public partial bool IsSyncingCloud { get; set; }
    [ObservableProperty] public partial string CloudWorkerUrl { get; set; } = CloudSyncSettings.DefaultWorkerUrl;
    [ObservableProperty] public partial string CloudStoreSlug { get; set; } = "";
    [ObservableProperty] public partial string CloudStoreApiKey { get; set; } = "";
    [ObservableProperty] public partial bool CloudAutoSyncOnStartup { get; set; }
    [ObservableProperty] public partial string CloudSyncStatus { get; set; } = "Enter your store slug and API key from Razr Config Hub.";

    public bool IsAppUpdatesTabActive => !IsCloudSyncTabActive;
    public bool CanSyncCloud => Mode == ApplicationMode.Developer && !IsSyncingCloud && !IsMoving && !_disposed;

    partial void OnIsCloudSyncTabActiveChanged(bool value) => OnPropertyChanged(nameof(IsAppUpdatesTabActive));
    partial void OnIsSyncingCloudChanged(bool value) => OnPropertyChanged(nameof(CanSyncCloud));

    private void InitializeCloudSync(ICloudConfigSyncService? service)
    {
        _cloudSync = service ?? new NoCloudConfigSyncService();
        try
        {
            var settings = _cloudSync.LoadSettings();
            CloudWorkerUrl = settings.WorkerUrl;
            CloudStoreSlug = settings.StoreSlug;
            CloudStoreApiKey = settings.StoreApiKey;
            CloudAutoSyncOnStartup = settings.AutoSyncOnStartup;
            if (settings.IsConfigured)
                CloudSyncStatus = $"Configured for store '{settings.StoreSlug}'.";
        }
        catch (Exception error)
        {
            CloudSyncStatus = $"Could not read cloud-sync.json: {error.Message}";
            AddLog(CloudSyncStatus);
        }
    }

    [RelayCommand] private void ShowAppUpdatesTab() => IsCloudSyncTabActive = false;
    [RelayCommand] private void ShowCloudSyncTab() => IsCloudSyncTabActive = true;

    [RelayCommand]
    private void SaveCloudSyncSettings()
    {
        try
        {
            _cloudSync.SaveSettings(BuildCloudSettings());
            CloudSyncStatus = "Cloud sync settings saved.";
        }
        catch (Exception error)
        {
            CloudSyncStatus = $"Could not save: {error.Message}";
        }
    }

    public Task CheckCloudSyncOnStartupAsync() => _startupCloudSyncTask ??= RunStartupCloudSyncAsync();

    private async Task RunStartupCloudSyncAsync()
    {
        if (_disposed || _cloudSync is NoCloudConfigSyncService) return;
        CloudSyncSettings settings;
        try { settings = _cloudSync.LoadSettings(); }
        catch { return; }
        if (!settings.AutoSyncOnStartup || !settings.IsConfigured) return;
        await Task.Yield();
        await SyncCloudCoreAsync(settings, automatic: true);
    }

    [RelayCommand]
    private async Task SyncCloudConfigAsync()
    {
        if (!CanSyncCloud) return;
        var settings = BuildCloudSettings();
        try { _cloudSync.SaveSettings(settings); }
        catch (Exception error)
        {
            CloudSyncStatus = $"Could not save settings: {error.Message}";
            return;
        }
        await SyncCloudCoreAsync(settings, automatic: false);
    }

    private async Task SyncCloudCoreAsync(CloudSyncSettings settings, bool automatic)
    {
        if (_disposed || IsSyncingCloud) return;
        IsSyncingCloud = true;
        CloudSyncStatus = "Syncing from Cloudflare Workers…";
        _cloudSyncCancellation = CancellationTokenSource.CreateLinkedTokenSource(_lifetime.Token);
        try
        {
            var result = await _cloudSync.SyncAsync(settings, _cloudSyncCancellation.Token);
            if (_disposed) return;
            ReloadSyncedPresentation();
            CloudSyncStatus = $"Synced {result.StoreName} (v{result.StoreVersion}) · {result.PaletteCount} colors · {result.Razr2OptionCount} Razr II options · {result.DownloadedImages} new image(s).";
            AddLog(CloudSyncStatus);
        }
        catch (OperationCanceledException) when (_lifetime.IsCancellationRequested) { }
        catch (Exception error)
        {
            CloudSyncStatus = $"Sync failed: {error.Message}";
            AddLog($"Cloud sync failed{(automatic ? " at startup" : "")}: {error.Message}");
        }
        finally
        {
            _cloudSyncCancellation?.Dispose();
            _cloudSyncCancellation = null;
            IsSyncingCloud = false;
        }
    }

    private void ReloadSyncedPresentation()
    {
        // Reload Razr I palette (preserving active relay order and statuses).
        _palette = _paletteStore.Load();
        _palette.Validate();
        var fixedPreset = _palette.GetFixedBackground();
        FixedWhiteBackground.Name = fixedPreset.Name;
        FixedWhiteBackground.Color = Brush.Parse(fixedPreset.Color);
        FixedWhiteBackground.PreviewImage = fixedPreset.PreviewImage;
        for (var id = 1; id <= 4; id++)
        {
            var preset = ColorForMotor(id);
            var curtain = Curtains.Single(c => c.Id == id);
            curtain.Name = preset.Name;
            curtain.Color = Brush.Parse(preset.Color);
            curtain.PreviewImage = preset.PreviewImage;
        }
        OnPropertyChanged(nameof(SelectionColor));

        // Reload Razr II catalog and position names without touching motor calibration.
        ReloadCameraNames();
        var latestRazr = _razrStore.Load();
        _razr.Position1Name = latestRazr.Position1Name;
        _razr.Position2Name = latestRazr.Position2Name;
        RebuildCameraPositions();

        // Reload Razr 3 backdrop keys without touching motor angles or simulation.
        var latestR3 = _razr3Store.Load();
        _razr3 = _razr3 with
        {
            FixedColor = latestR3.FixedColor,
            M1Color = latestR3.M1Color,
            M2Color = latestR3.M2Color,
            M3Color = latestR3.M3Color,
            M4Color = latestR3.M4Color
        };
        OnPropertyChanged(nameof(Razr3Colors));
        RebuildRazr3Backgrounds();
    }

    private CloudSyncSettings BuildCloudSettings() => new()
    {
        WorkerUrl = CloudWorkerUrl.Trim().TrimEnd('/'),
        StoreSlug = CloudStoreSlug.Trim().ToLowerInvariant(),
        StoreApiKey = CloudStoreApiKey.Trim(),
        AutoSyncOnStartup = CloudAutoSyncOnStartup
    };
}
