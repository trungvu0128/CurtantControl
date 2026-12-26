using CurtantControl.Services;
using CurtantControl.ViewModels;

internal static class WifiChecks
{
    public static void Run()
    {
        CheckParsers();
        CheckKeyboard();
        CheckWifiViewModelFlow().GetAwaiter().GetResult();
        Console.WriteLine("PASS: Wi-Fi parsers, on-screen keyboard, and Wi-Fi view model flow");
    }

    private static void CheckParsers()
    {
        // nmcli device detection
        var dev = LinuxWifiService.ParseNmcliWifiDevice("eth0:ethernet\nwlan0:wifi\nlo:loopback\n");
        Assert(dev == "wlan0", $"Expected wlan0, got {dev}");

        // nmcli wifi list with escaped colons, duplicates, and open network
        var nmcliList = """
            *:Studio\:5G:78:WPA2
            :Studio\:5G:42:WPA2
            :GuestNet:65:--
            ::90:WPA2
            :CafeNet:82:WPA1 WPA2
            """;
        var saved = new HashSet<string>(StringComparer.Ordinal) { "Studio:5G", "CafeNet" };
        var parsedNmcli = LinuxWifiService.ParseNmcliWifiList(nmcliList, saved);
        Assert(parsedNmcli.Count == 3, $"Expected 3 deduplicated nmcli networks, got {parsedNmcli.Count}");
        Assert(parsedNmcli[0].Ssid == "Studio:5G" && parsedNmcli[0].IsConnected && parsedNmcli[0].SignalPercent == 78 && parsedNmcli[0].IsSaved,
            "Connected Studio:5G should be first with stronger signal and saved flag");
        Assert(parsedNmcli[1].Ssid == "CafeNet" && parsedNmcli[1].IsSecured, "CafeNet should be second and secured");
        Assert(parsedNmcli[2].Ssid == "GuestNet" && !parsedNmcli[2].IsSecured && parsedNmcli[2].Security == "Open",
            "GuestNet should be parsed as Open");

        // wpa_cli status parser
        var wpaStatus = LinuxWifiService.ParseWpaStatus("""
            bssid=aa:bb:cc:dd:ee:ff
            freq=5180
            ssid=Photobooth WiFi
            wpa_state=COMPLETED
            ip_address=192.168.1.42
            """);
        Assert(wpaStatus.IsConnected && wpaStatus.ConnectedSsid == "Photobooth WiFi" && wpaStatus.IpAddress == "192.168.1.42",
            "wpa_cli COMPLETED status should parse SSID and IP");

        var wpaDisconnected = LinuxWifiService.ParseWpaStatus("wpa_state=SCANNING\n");
        Assert(!wpaDisconnected.IsConnected && wpaDisconnected.ConnectedSsid is null,
            "wpa_cli SCANNING status should be disconnected");

        // wpa_cli scan_results parser
        var scanOutput = """
            bssid / frequency / signal level / flags / ssid
            aa:bb:cc:dd:ee:01	2412	-45	[WPA2-PSK-CCMP][ESS]	StudioMain
            aa:bb:cc:dd:ee:02	5180	-70	[WPA2-PSK-CCMP][ESS]	StudioMain
            aa:bb:cc:dd:ee:03	2437	-80	[ESS]	OpenBooth
            aa:bb:cc:dd:ee:04	2462	-60	[WPA3-SAE-CCMP][ESS]	NextGen
            """;
        var parsedWpa = LinuxWifiService.ParseWpaScanResults(scanOutput, connectedSsid: "OpenBooth", savedSsids: new HashSet<string> { "StudioMain" });
        Assert(parsedWpa.Count == 3, $"Expected 3 wpa_cli networks, got {parsedWpa.Count}");
        Assert(parsedWpa[0].Ssid == "OpenBooth" && parsedWpa[0].IsConnected && !parsedWpa[0].IsSecured,
            "Connected OpenBooth should appear first");
        Assert(parsedWpa[1].Ssid == "StudioMain" && parsedWpa[1].SignalPercent == 100 && parsedWpa[1].IsSaved,
            "StudioMain should keep strongest signal (-45 dBm -> 100%)");
        Assert(parsedWpa[2].Ssid == "NextGen" && parsedWpa[2].Security == "WPA3",
            "NextGen should parse WPA3 security");

        Assert(LinuxWifiService.SignalDbmToPercent(-100) == 0, "Expected 0% at -100 dBm");
        Assert(LinuxWifiService.SignalDbmToPercent(-75) == 50, "Expected 50% at -75 dBm");
        Assert(LinuxWifiService.SignalDbmToPercent(-50) == 100, "Expected 100% at -50 dBm");
        Assert(LinuxWifiService.QuoteWpaValue("a\"b\\c") == "\"a\\\"b\\\\c\"", "WPA quoting should escape quotes and backslashes");
    }

    private static void CheckKeyboard()
    {
        var kb = new OnScreenKeyboardViewModel();
        string? submitted = null;
        string? live = null;

        kb.Open("Password", "ab", isPassword: true, text => submitted = text, text => live = text);
        Assert(kb.IsOpen && kb.IsPassword && kb.DisplayText == "●●", "Password should be masked initially");

        kb.ToggleShiftCommand.Execute(null);
        Assert(kb.IsShift && kb.UseUpperCase, "Shift should activate uppercase");
        kb.TypeKeyCommand.Execute("C");
        Assert(!kb.IsShift && kb.Text == "abC", "One-shot shift should reset after typing a key");

        kb.ToggleShiftCommand.Execute(null); // Shift
        kb.ToggleShiftCommand.Execute(null); // Caps
        Assert(kb.IsCapsLock && kb.UseUpperCase, "Second shift press should lock caps");
        kb.TypeKeyCommand.Execute("D");
        kb.TypeKeyCommand.Execute("E");
        Assert(kb.IsCapsLock && kb.Text == "abCDE", "Caps lock should stay active");

        kb.ToggleSymbolsCommand.Execute(null);
        Assert(kb.IsSymbols && kb.Row1.Contains("@"), "Symbols toggle should show symbol row");
        kb.TypeKeyCommand.Execute("@");
        kb.BackspaceCommand.Execute(null);
        kb.TypeKeyCommand.Execute("!");
        kb.SpaceCommand.Execute(null);
        Assert(kb.Text == "abCDE! " && live == "abCDE! ", "Live callback should mirror typing, backspace, and space");

        kb.ToggleRevealCommand.Execute(null);
        Assert(kb.DisplayText == "abCDE! ", "Reveal should show plain text");

        kb.SubmitCommand.Execute(null);
        Assert(!kb.IsOpen && submitted == "abCDE! ", "Submit should close keyboard and pass result");
    }

    private static async Task CheckWifiViewModelFlow()
    {
        var fake = new FakeWifiService();
        await using var vm = new MainViewModel(new PhotoboothSettings(), wifiService: fake);
        vm.EnterDeveloperModeCommand.Execute(null);

        vm.OpenWifiCommand.Execute(null);
        Assert(vm.IsWifiDialogOpen, "Wi-Fi dialog should open in Developer mode");
        Assert(!vm.CanChangeMode && !vm.CanSelectScene, "Mode and scene changes should be blocked while Wi-Fi dialog is open");

        await WaitUntilAsync(() => !vm.IsWifiBusy);
        Assert(vm.WifiNetworks.Count == 2 && vm.WifiConnectedSummary.Contains("StudioA"), "Initial scan should populate networks and status");

        // Selecting a secured, disconnected network should pre-fill SSID and open keyboard.
        var secured = vm.WifiNetworks.First(n => n.Ssid == "StudioB");
        vm.SelectWifiNetworkCommand.Execute(secured);
        Assert(vm.WifiSsid == "StudioB" && vm.Keyboard.IsOpen && vm.Keyboard.IsPassword, "Selecting secured network should open password keyboard");

        vm.Keyboard.TypeKeyCommand.Execute("S");
        vm.Keyboard.TypeKeyCommand.Execute("e");
        vm.Keyboard.TypeKeyCommand.Execute("c");
        vm.Keyboard.TypeKeyCommand.Execute("r");
        vm.Keyboard.TypeKeyCommand.Execute("e");
        vm.Keyboard.TypeKeyCommand.Execute("t");
        vm.Keyboard.TypeKeyCommand.Execute("1");
        vm.Keyboard.TypeKeyCommand.Execute("2");
        vm.Keyboard.SubmitCommand.Execute(null);
        Assert(vm.WifiPassword == "Secret12", "Submitted keyboard text should update WifiPassword");

        await vm.ConnectWifiCommand.ExecuteAsync(null);
        Assert(fake.LastConnectSsid == "StudioB" && fake.LastConnectPassword == "Secret12", "Connect should forward SSID and password");
        Assert(vm.IsWifiConnected && vm.WifiConnectedSummary.Contains("StudioB") && vm.WifiPassword == "", "Password should clear after successful connect");

        await vm.DisconnectWifiCommand.ExecuteAsync(null);
        Assert(!vm.IsWifiConnected && vm.WifiConnectedSummary == "Not connected", "Disconnect should update state");

        vm.CloseWifiCommand.Execute(null);
        Assert(!vm.IsWifiDialogOpen && !vm.Keyboard.IsOpen && vm.CanChangeMode, "Closing Wi-Fi dialog should close keyboard and restore mode change");
    }

    private static async Task WaitUntilAsync(Func<bool> predicate)
    {
        for (var i = 0; i < 100; i++)
        {
            if (predicate()) return;
            await Task.Delay(20);
        }
        throw new InvalidOperationException("Timed out waiting for Wi-Fi task completion.");
    }

    private static void Assert(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException($"WifiCheck failed: {message}");
    }

    private sealed class FakeWifiService : IWifiService
    {
        private bool _connected = true;
        private string? _ssid = "StudioA";
        public string? LastConnectSsid { get; private set; }
        public string? LastConnectPassword { get; private set; }

        public Task<WifiStatus> GetStatusAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult(new WifiStatus(true, _connected, _ssid, _connected ? "192.168.1.50" : null, "nmcli"));

        public Task<IReadOnlyList<WifiNetwork>> ScanAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult<IReadOnlyList<WifiNetwork>>(new[]
            {
                new WifiNetwork("StudioA", 85, "WPA2", IsConnected: _connected && _ssid == "StudioA", IsSaved: true),
                new WifiNetwork("StudioB", 72, "WPA2", IsConnected: _connected && _ssid == "StudioB", IsSaved: false),
            });

        public Task<WifiStatus> ConnectAsync(string ssid, string password, bool isHidden = false, CancellationToken cancellationToken = default)
        {
            LastConnectSsid = ssid;
            LastConnectPassword = password;
            _connected = true;
            _ssid = ssid;
            return Task.FromResult(new WifiStatus(true, true, ssid, "192.168.1.88", "nmcli", $"Connected to {ssid}."));
        }

        public Task<WifiStatus> DisconnectAsync(CancellationToken cancellationToken = default)
        {
            _connected = false;
            _ssid = null;
            return Task.FromResult(new WifiStatus(true, false, null, null, "nmcli", "Disconnected."));
        }
    }
}
