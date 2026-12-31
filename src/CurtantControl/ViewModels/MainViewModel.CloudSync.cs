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
    [ObservableProperty] public partial bool CloudAutoSyncOnStartup { get; set; }
    [ObservableProperty] public partial string CloudSyncStatus { get; set; } = "Ready to sync JSON options from your Worker URL.";

    public bool IsAppUpdatesTabActive => !IsCloudSyncTabActive;
    // Always keep Sync now enabled unless a sync request is already running.
    public bool CanSyncCloud => !IsSyncingCloud && !_disposed;

    partial void OnIsCloudSyncTabActiveChanged(bool value) => OnPropertyChanged(nameof(IsAppUpdatesTabActive));
    partial void OnIsSyncingCloudChanged(bool value) => OnPropertyChanged(nameof(CanSyncCloud));

    private void InitializeCloudSync(ICloudConfigSyncService? service)
    {
        _cloudSync = service ?? new NoCloudConfigSyncService();
        try
        {
            var settings = _cloudSync.LoadSettings();
            CloudWorkerUrl = settings.WorkerUrl;
            CloudAutoSyncOnStartup = settings.AutoSyncOnStartup;
            if (settings.IsConfigured)
                CloudSyncStatus = "Ready to sync. Local slot and room assignments are preserved.";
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
            CloudSyncStatus = "JSON sync settings saved.";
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
        CloudSyncStatus = "Syncing JSON options from Cloudflare Workers…";
        _cloudSyncCancellation = CancellationTokenSource.CreateLinkedTokenSource(_lifetime.Token);
        try
        {
            var result = await _cloudSync.SyncAsync(settings, _cloudSyncCancellation.Token);
            if (_disposed) return;
            ReloadSyncedPresentation();
            var preservedNote = result.PreservedItems is { Count: > 0 } preserved
                ? $" Kept locally (removed online, still assigned): {string.Join(", ", preserved)}."
                : string.Empty;
            CloudSyncStatus = $"Synced v{result.CatalogVersion} · {result.PaletteCount} color(s) · {result.Razr2OptionCount} Razr II option(s) · {result.DownloadedImages} new image(s).{preservedNote}";
            AddLog(CloudSyncStatus);
        }
        catch (OperationCanceledException) when (_lifetime.IsCancellationRequested) { }
        catch (Exception error)
        {
            CloudSyncStatus = $"Sync failed: {error.Message}";
            AddLog($"JSON sync failed{(automatic ? " at startup" : "")}: {error.Message}");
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
        // Reload Razr I palette (local FixedBackground, Slots, relay order stay untouched).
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

        // Reload Razr II options catalog (local Position1Name/Position2Name and motor calibration stay untouched).
        ReloadCameraNames();
        RebuildCameraPositions();

        // Refresh Razr 3 colors/names/images using existing local backdrop keys.
        OnPropertyChanged(nameof(Razr3Colors));
        RebuildRazr3Backgrounds();
    }

    private CloudSyncSettings BuildCloudSettings() => new()
    {
        WorkerUrl = CloudWorkerUrl.Trim().TrimEnd('/'),
        AutoSyncOnStartup = CloudAutoSyncOnStartup
    };
}
