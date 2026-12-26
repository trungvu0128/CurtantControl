using System;
using System.Collections.ObjectModel;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using CurtantControl.Services;

namespace CurtantControl.ViewModels;

public partial class MainViewModel
{
    private IWifiService _wifi = null!;
    private CancellationTokenSource? _wifiCancellation;
    private Task? _wifiTask;

    public OnScreenKeyboardViewModel Keyboard { get; } = new();
    public ObservableCollection<WifiNetwork> WifiNetworks { get; } = new();

    [ObservableProperty] public partial bool IsWifiDialogOpen { get; set; }
    [ObservableProperty] public partial bool IsWifiBusy { get; set; }
    [ObservableProperty] public partial bool IsWifiConnected { get; set; }
    [ObservableProperty] public partial string WifiBackendLabel { get; set; } = "";
    [ObservableProperty] public partial string WifiConnectedSummary { get; set; } = "Not connected";
    [ObservableProperty] public partial string WifiStatusMessage { get; set; } = "Tap Refresh to scan nearby Wi-Fi networks.";
    [ObservableProperty] public partial string WifiError { get; set; } = "";
    [ObservableProperty] public partial string WifiSsid { get; set; } = "";
    [ObservableProperty] public partial string WifiPassword { get; set; } = "";
    [ObservableProperty] public partial bool IsWifiHidden { get; set; }
    [ObservableProperty] public partial bool RevealWifiPassword { get; set; }
    [ObservableProperty] public partial WifiNetwork? SelectedWifiNetwork { get; set; }

    public string WifiPasswordDisplay => RevealWifiPassword || WifiPassword.Length == 0
        ? WifiPassword
        : new string('●', WifiPassword.Length);

    public string WifiPasswordMaskChar => RevealWifiPassword ? "\0" : "●";
    public string WifiRevealLabel => RevealWifiPassword ? "Hide" : "Show";
    public bool CanWifiAction => IsWifiDialogOpen && !IsWifiBusy && !_disposed;
    public bool CanConnectWifi => CanWifiAction && !string.IsNullOrWhiteSpace(WifiSsid);
    public bool CanDisconnectWifi => CanWifiAction && IsWifiConnected;

    partial void OnIsWifiDialogOpenChanged(bool value)
    {
        if (!value)
        {
            Keyboard.CloseCommand.Execute(null);
            _wifiCancellation?.Cancel();
        }
        NotifyWifiActions();
        OnPropertyChanged(nameof(CanSelectScene));
        NotifyUserActions();
    }

    partial void OnIsWifiBusyChanged(bool value) => NotifyWifiActions();
    partial void OnIsWifiConnectedChanged(bool value) => NotifyWifiActions();

    partial void OnWifiSsidChanged(string value) => NotifyWifiActions();

    partial void OnWifiPasswordChanged(string value)
    {
        OnPropertyChanged(nameof(WifiPasswordDisplay));
    }

    partial void OnRevealWifiPasswordChanged(bool value)
    {
        OnPropertyChanged(nameof(WifiPasswordDisplay));
        OnPropertyChanged(nameof(WifiPasswordMaskChar));
        OnPropertyChanged(nameof(WifiRevealLabel));
    }

    partial void OnSelectedWifiNetworkChanged(WifiNetwork? value)
    {
        if (value is null) return;
        WifiSsid = value.Ssid;
        IsWifiHidden = false;
        WifiError = "";
        if (!value.IsSecured)
            WifiPassword = "";
    }

    private void NotifyWifiActions()
    {
        OnPropertyChanged(nameof(CanWifiAction));
        OnPropertyChanged(nameof(CanConnectWifi));
        OnPropertyChanged(nameof(CanDisconnectWifi));
    }

    [RelayCommand]
    private void OpenWifi()
    {
        if (!CanConfigureRazr || IsSettingsOpen) return;
        WifiError = "";
        IsWifiDialogOpen = true;
        _wifiTask = RefreshWifiAsync();
    }

    [RelayCommand]
    private void CloseWifi()
    {
        Keyboard.CloseCommand.Execute(null);
        _wifiCancellation?.Cancel();
        IsWifiDialogOpen = false;
    }

    [RelayCommand]
    private async Task RefreshWifiAsync()
    {
        if (_disposed || IsWifiBusy) return;
        WifiError = "";
        IsWifiBusy = true;
        WifiStatusMessage = "Scanning for Wi-Fi networks…";

        using var linked = CreateWifiCancellation();
        try
        {
            var status = await _wifi.GetStatusAsync(linked.Token);
            if (_disposed) return;
            ApplyWifiStatus(status);

            if (!status.IsSupported)
            {
                WifiNetworks.Clear();
                WifiStatusMessage = status.Message ?? "Wi-Fi management is unavailable on this device.";
                return;
            }

            var networks = await _wifi.ScanAsync(linked.Token);
            if (_disposed) return;
            WifiNetworks.Clear();
            foreach (var network in networks)
                WifiNetworks.Add(network);

            if (SelectedWifiNetwork is not null)
                SelectedWifiNetwork = WifiNetworks.FirstOrDefault(n => string.Equals(n.Ssid, SelectedWifiNetwork.Ssid, StringComparison.Ordinal));

            WifiStatusMessage = networks.Count == 0
                ? "No Wi-Fi networks found. Try Refresh or enter a hidden network."
                : $"Found {networks.Count} network{(networks.Count == 1 ? "" : "s")}.";
        }
        catch (OperationCanceledException) { }
        catch (Exception error)
        {
            if (!_disposed)
            {
                WifiError = error.Message;
                WifiStatusMessage = "Could not scan Wi-Fi networks.";
                AddLog($"Wi-Fi scan error: {error.Message}");
            }
        }
        finally
        {
            ReleaseWifiCancellation(linked);
            if (!_disposed) IsWifiBusy = false;
        }
    }

    [RelayCommand]
    private void SelectWifiNetwork(WifiNetwork? network)
    {
        if (network is null || !CanWifiAction) return;
        SelectedWifiNetwork = network;
        WifiSsid = network.Ssid;
        IsWifiHidden = false;
        WifiError = "";
        if (network.IsSecured && !network.IsConnected)
            OpenWifiPasswordKeyboard();
    }

    [RelayCommand]
    private async Task ConnectWifiAsync()
    {
        if (!CanConnectWifi) return;
        Keyboard.CloseCommand.Execute(null);
        var ssid = WifiSsid.Trim();
        var password = WifiPassword;
        var isHidden = IsWifiHidden;

        WifiError = "";
        IsWifiBusy = true;
        WifiStatusMessage = $"Connecting to '{ssid}'…";

        using var linked = CreateWifiCancellation();
        try
        {
            var status = await _wifi.ConnectAsync(ssid, password, isHidden, linked.Token);
            if (_disposed) return;
            ApplyWifiStatus(status);

            if (status.IsConnected)
            {
                WifiPassword = "";
                WifiStatusMessage = status.Message ?? $"Connected to {status.ConnectedSsid ?? ssid}.";
                AddLog($"Wi-Fi connected · {status.ConnectedSsid ?? ssid}" + (string.IsNullOrWhiteSpace(status.IpAddress) ? "" : $" ({status.IpAddress})"));
                await RefreshNetworkListOnlyAsync(linked.Token);
            }
            else
            {
                WifiError = status.Message ?? $"Could not connect to '{ssid}'.";
                WifiStatusMessage = "Connection failed.";
                AddLog($"Wi-Fi connect failed · {ssid}: {WifiError}");
            }
        }
        catch (OperationCanceledException) { }
        catch (Exception error)
        {
            if (!_disposed)
            {
                WifiError = error.Message;
                WifiStatusMessage = "Connection failed.";
                AddLog($"Wi-Fi connect error: {error.Message}");
            }
        }
        finally
        {
            ReleaseWifiCancellation(linked);
            if (!_disposed) IsWifiBusy = false;
        }
    }

    [RelayCommand]
    private async Task DisconnectWifiAsync()
    {
        if (!CanDisconnectWifi) return;
        Keyboard.CloseCommand.Execute(null);
        WifiError = "";
        IsWifiBusy = true;
        WifiStatusMessage = "Disconnecting…";

        using var linked = CreateWifiCancellation();
        try
        {
            var status = await _wifi.DisconnectAsync(linked.Token);
            if (_disposed) return;
            ApplyWifiStatus(status);
            WifiStatusMessage = status.IsConnected ? (status.Message ?? "Still connected.") : (status.Message ?? "Disconnected.");
            AddLog($"Wi-Fi disconnected.");
            if (status.IsSupported)
                await RefreshNetworkListOnlyAsync(linked.Token);
        }
        catch (OperationCanceledException) { }
        catch (Exception error)
        {
            if (!_disposed)
            {
                WifiError = error.Message;
                WifiStatusMessage = "Disconnect failed.";
                AddLog($"Wi-Fi disconnect error: {error.Message}");
            }
        }
        finally
        {
            ReleaseWifiCancellation(linked);
            if (!_disposed) IsWifiBusy = false;
        }
    }

    [RelayCommand]
    private void ToggleWifiPasswordVisibility() => RevealWifiPassword = !RevealWifiPassword;

    [RelayCommand]
    private void OpenWifiSsidKeyboard()
    {
        if (!CanWifiAction) return;
        Keyboard.Open(
            targetLabel: "Wi-Fi Name (SSID)",
            initialText: WifiSsid,
            isPassword: false,
            onSubmit: text =>
            {
                WifiSsid = text;
                if (SelectedWifiNetwork is null || !string.Equals(SelectedWifiNetwork.Ssid, text, StringComparison.Ordinal))
                    SelectedWifiNetwork = null;
            },
            onChanged: text => WifiSsid = text,
            submitLabel: "Done");
    }

    [RelayCommand]
    private void OpenWifiPasswordKeyboard()
    {
        if (!CanWifiAction) return;
        var label = string.IsNullOrWhiteSpace(WifiSsid) ? "Password" : $"Password · {WifiSsid.Trim()}";
        Keyboard.Open(
            targetLabel: label,
            initialText: WifiPassword,
            isPassword: true,
            onSubmit: text =>
            {
                WifiPassword = text;
            },
            onChanged: text => WifiPassword = text,
            submitLabel: "Done");
    }

    private async Task RefreshNetworkListOnlyAsync(CancellationToken cancellationToken)
    {
        try
        {
            var networks = await _wifi.ScanAsync(cancellationToken);
            if (_disposed) return;
            WifiNetworks.Clear();
            foreach (var network in networks)
                WifiNetworks.Add(network);
        }
        catch (OperationCanceledException) { }
        catch { /* Keep current status even if post-connect rescan fails. */ }
    }

    private void ApplyWifiStatus(WifiStatus status)
    {
        IsWifiConnected = status.IsConnected;
        WifiBackendLabel = string.IsNullOrWhiteSpace(status.Backend) || status.Backend == "none"
            ? ""
            : status.Backend.ToUpperInvariant();
        if (status.IsConnected && !string.IsNullOrWhiteSpace(status.ConnectedSsid))
        {
            WifiConnectedSummary = string.IsNullOrWhiteSpace(status.IpAddress)
                ? $"Connected · {status.ConnectedSsid}"
                : $"Connected · {status.ConnectedSsid} · {status.IpAddress}";
        }
        else
        {
            WifiConnectedSummary = "Not connected";
        }
    }

    private CancellationTokenSource CreateWifiCancellation()
    {
        _wifiCancellation?.Cancel();
        var linked = CancellationTokenSource.CreateLinkedTokenSource(_lifetime.Token);
        _wifiCancellation = linked;
        return linked;
    }

    private void ReleaseWifiCancellation(CancellationTokenSource linked)
    {
        if (ReferenceEquals(_wifiCancellation, linked))
            _wifiCancellation = null;
    }
}
