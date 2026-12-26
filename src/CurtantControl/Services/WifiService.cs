using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace CurtantControl.Services;

public sealed record WifiNetwork(
    string Ssid,
    int SignalPercent,
    string Security,
    bool IsConnected = false,
    bool IsSaved = false)
{
    public bool IsSecured => !string.IsNullOrWhiteSpace(Security)
        && !string.Equals(Security, "Open", StringComparison.OrdinalIgnoreCase)
        && !string.Equals(Security, "--", StringComparison.Ordinal);

    public string SignalLabel => $"{Math.Clamp(SignalPercent, 0, 100)}%";

    public string SignalBars => SignalPercent switch
    {
        >= 75 => "▂▄▆█",
        >= 50 => "▂▄▆░",
        >= 25 => "▂▄░░",
        _ => "▂░░░"
    };
}

public sealed record WifiStatus(
    bool IsSupported,
    bool IsConnected,
    string? ConnectedSsid,
    string? IpAddress,
    string Backend,
    string? Message = null);

public interface IWifiService
{
    Task<WifiStatus> GetStatusAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<WifiNetwork>> ScanAsync(CancellationToken cancellationToken = default);
    Task<WifiStatus> ConnectAsync(string ssid, string password, bool isHidden = false, CancellationToken cancellationToken = default);
    Task<WifiStatus> DisconnectAsync(CancellationToken cancellationToken = default);
}

public sealed class NoWifiService : IWifiService
{
    private readonly string _reason;

    public NoWifiService(string reason = "Wi-Fi management is not configured on this system.") => _reason = reason;

    public Task<WifiStatus> GetStatusAsync(CancellationToken cancellationToken = default) =>
        Task.FromResult(new WifiStatus(false, false, null, null, "none", _reason));

    public Task<IReadOnlyList<WifiNetwork>> ScanAsync(CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<WifiNetwork>>(Array.Empty<WifiNetwork>());

    public Task<WifiStatus> ConnectAsync(string ssid, string password, bool isHidden = false, CancellationToken cancellationToken = default) =>
        Task.FromResult(new WifiStatus(false, false, null, null, "none", _reason));

    public Task<WifiStatus> DisconnectAsync(CancellationToken cancellationToken = default) =>
        Task.FromResult(new WifiStatus(false, false, null, null, "none", _reason));
}

public sealed class LinuxWifiService : IWifiService
{
    private const int CommandTimeoutSeconds = 20;
    private readonly string _preferredInterface;

    public LinuxWifiService(string preferredInterface = "wlan0")
    {
        _preferredInterface = string.IsNullOrWhiteSpace(preferredInterface) ? "wlan0" : preferredInterface;
    }

    public async Task<WifiStatus> GetStatusAsync(CancellationToken cancellationToken = default)
    {
        if (!RuntimeInformation.IsOSPlatform(OSPlatform.Linux))
            return new WifiStatus(false, false, null, null, "unsupported", "Wi-Fi control is supported on Raspberry Pi (Linux).");

        var backend = await DetectBackendAsync(cancellationToken).ConfigureAwait(false);
        return backend.Kind switch
        {
            BackendKind.Nmcli => await GetNmcliStatusAsync(backend.Executable, cancellationToken).ConfigureAwait(false),
            BackendKind.WpaCli => await GetWpaStatusAsync(backend.Executable, backend.Interface, cancellationToken).ConfigureAwait(false),
            _ => new WifiStatus(false, false, null, null, "none", "No Wi-Fi tool found (expected nmcli or wpa_cli).")
        };
    }

    public async Task<IReadOnlyList<WifiNetwork>> ScanAsync(CancellationToken cancellationToken = default)
    {
        if (!RuntimeInformation.IsOSPlatform(OSPlatform.Linux))
            return Array.Empty<WifiNetwork>();

        var backend = await DetectBackendAsync(cancellationToken).ConfigureAwait(false);
        return backend.Kind switch
        {
            BackendKind.Nmcli => await ScanNmcliAsync(backend.Executable, cancellationToken).ConfigureAwait(false),
            BackendKind.WpaCli => await ScanWpaCliAsync(backend.Executable, backend.Interface, cancellationToken).ConfigureAwait(false),
            _ => throw new InvalidOperationException("No Wi-Fi tool found (expected nmcli or wpa_cli).")
        };
    }

    public async Task<WifiStatus> ConnectAsync(string ssid, string password, bool isHidden = false, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(ssid))
            throw new ArgumentException("Please enter or select a Wi-Fi network name (SSID).", nameof(ssid));

        if (!RuntimeInformation.IsOSPlatform(OSPlatform.Linux))
            return new WifiStatus(false, false, null, null, "unsupported", "Wi-Fi control is supported on Raspberry Pi (Linux).");

        var backend = await DetectBackendAsync(cancellationToken).ConfigureAwait(false);
        return backend.Kind switch
        {
            BackendKind.Nmcli => await ConnectNmcliAsync(backend.Executable, backend.Interface, ssid.Trim(), password, isHidden, cancellationToken).ConfigureAwait(false),
            BackendKind.WpaCli => await ConnectWpaCliAsync(backend.Executable, backend.Interface, ssid.Trim(), password, isHidden, cancellationToken).ConfigureAwait(false),
            _ => new WifiStatus(false, false, null, null, "none", "No Wi-Fi tool found (expected nmcli or wpa_cli).")
        };
    }

    public async Task<WifiStatus> DisconnectAsync(CancellationToken cancellationToken = default)
    {
        if (!RuntimeInformation.IsOSPlatform(OSPlatform.Linux))
            return new WifiStatus(false, false, null, null, "unsupported", "Wi-Fi control is supported on Raspberry Pi (Linux).");

        var backend = await DetectBackendAsync(cancellationToken).ConfigureAwait(false);
        if (backend.Kind == BackendKind.Nmcli)
        {
            var result = await RunProcessAsync(backend.Executable, ["device", "disconnect", backend.Interface], cancellationToken).ConfigureAwait(false);
            if (result.ExitCode != 0)
                return new WifiStatus(true, false, null, null, "nmcli", FormatError("Disconnect failed", result));
            return await GetNmcliStatusAsync(backend.Executable, cancellationToken).ConfigureAwait(false);
        }

        if (backend.Kind == BackendKind.WpaCli)
        {
            var result = await RunProcessAsync(backend.Executable, ["-i", backend.Interface, "disconnect"], cancellationToken).ConfigureAwait(false);
            if (result.ExitCode != 0)
                return new WifiStatus(true, false, null, null, "wpa_cli", FormatError("Disconnect failed", result));
            return new WifiStatus(true, false, null, null, "wpa_cli", "Disconnected.");
        }

        return new WifiStatus(false, false, null, null, "none", "No Wi-Fi tool found (expected nmcli or wpa_cli).");
    }

    private enum BackendKind { None, Nmcli, WpaCli }

    private sealed record BackendInfo(BackendKind Kind, string Executable, string Interface);

    private async Task<BackendInfo> DetectBackendAsync(CancellationToken cancellationToken)
    {
        var iface = FindWirelessInterface();
        var nmcli = FindExecutable("nmcli", "/usr/bin/nmcli", "/bin/nmcli");
        if (nmcli is not null)
        {
            var check = await RunProcessAsync(nmcli, ["-t", "-f", "DEVICE,TYPE", "device", "status"], cancellationToken).ConfigureAwait(false);
            if (check.ExitCode == 0)
            {
                var wifiDevice = ParseNmcliWifiDevice(check.StdOut);
                if (wifiDevice is not null)
                    return new BackendInfo(BackendKind.Nmcli, nmcli, wifiDevice);
            }
        }

        var wpaCli = FindExecutable("wpa_cli", "/sbin/wpa_cli", "/usr/sbin/wpa_cli", "/usr/bin/wpa_cli");
        if (wpaCli is not null)
            return new BackendInfo(BackendKind.WpaCli, wpaCli, iface);

        if (nmcli is not null)
            return new BackendInfo(BackendKind.Nmcli, nmcli, iface);

        return new BackendInfo(BackendKind.None, "", iface);
    }

    private string FindWirelessInterface()
    {
        try
        {
            var netDir = "/sys/class/net";
            if (!Directory.Exists(netDir)) return _preferredInterface;
            var interfaces = Directory.GetDirectories(netDir)
                .Where(dir => Directory.Exists(Path.Combine(dir, "wireless")))
                .Select(Path.GetFileName)
                .Where(name => !string.IsNullOrWhiteSpace(name))
                .Cast<string>()
                .OrderBy(name => name == _preferredInterface ? 0 : 1)
                .ThenBy(name => name, StringComparer.Ordinal)
                .ToArray();
            return interfaces.FirstOrDefault() ?? _preferredInterface;
        }
        catch
        {
            return _preferredInterface;
        }
    }

    private static string? FindExecutable(string name, params string[] knownPaths)
    {
        foreach (var path in knownPaths)
        {
            if (File.Exists(path)) return path;
        }
        var envPath = Environment.GetEnvironmentVariable("PATH");
        if (string.IsNullOrEmpty(envPath)) return null;
        foreach (var dir in envPath.Split(':', StringSplitOptions.RemoveEmptyEntries))
        {
            var candidate = Path.Combine(dir, name);
            if (File.Exists(candidate)) return candidate;
        }
        return null;
    }

    private async Task<WifiStatus> GetNmcliStatusAsync(string nmcli, CancellationToken cancellationToken)
    {
        var result = await RunProcessAsync(nmcli, ["-t", "-f", "ACTIVE,SSID", "device", "wifi"], cancellationToken).ConfigureAwait(false);
        if (result.ExitCode != 0)
            return new WifiStatus(true, false, null, null, "nmcli", FormatError("Unable to read Wi-Fi status", result));

        string? connectedSsid = null;
        foreach (var line in result.StdOut.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var fields = SplitNmcliEscapedLine(line);
            if (fields.Count >= 2 && string.Equals(fields[0], "yes", StringComparison.OrdinalIgnoreCase))
            {
                connectedSsid = fields[1];
                break;
            }
        }

        var ip = connectedSsid is null ? null : await GetLocalIpAddressAsync(cancellationToken).ConfigureAwait(false);
        return new WifiStatus(
            true,
            !string.IsNullOrEmpty(connectedSsid),
            string.IsNullOrEmpty(connectedSsid) ? null : connectedSsid,
            ip,
            "nmcli",
            string.IsNullOrEmpty(connectedSsid) ? "Not connected." : null);
    }

    private async Task<IReadOnlyList<WifiNetwork>> ScanNmcliAsync(string nmcli, CancellationToken cancellationToken)
    {
        var rescan = await RunProcessAsync(nmcli, ["-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "device", "wifi", "list", "--rescan", "yes"], cancellationToken).ConfigureAwait(false);
        if (rescan.ExitCode != 0)
        {
            rescan = await RunProcessAsync(nmcli, ["-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "device", "wifi", "list"], cancellationToken).ConfigureAwait(false);
            if (rescan.ExitCode != 0)
                throw new InvalidOperationException(FormatError("Wi-Fi scan failed", rescan));
        }

        var saved = new HashSet<string>(StringComparer.Ordinal);
        var conResult = await RunProcessAsync(nmcli, ["-t", "-f", "NAME,TYPE", "connection", "show"], cancellationToken).ConfigureAwait(false);
        if (conResult.ExitCode == 0)
        {
            foreach (var line in conResult.StdOut.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                var fields = SplitNmcliEscapedLine(line);
                if (fields.Count >= 2 && fields[1].Contains("wireless", StringComparison.OrdinalIgnoreCase))
                    saved.Add(fields[0]);
            }
        }

        return ParseNmcliWifiList(rescan.StdOut, saved);
    }

    private async Task<WifiStatus> ConnectNmcliAsync(string nmcli, string iface, string ssid, string password, bool isHidden, CancellationToken cancellationToken)
    {
        var args = new List<string> { "device", "wifi", "connect", ssid, "ifname", iface };
        if (!string.IsNullOrEmpty(password))
        {
            args.Add("password");
            args.Add(password);
        }
        if (isHidden)
        {
            args.Add("hidden");
            args.Add("yes");
        }

        var result = await RunProcessAsync(nmcli, args, cancellationToken, timeoutSeconds: 30).ConfigureAwait(false);
        if (result.ExitCode != 0)
            return new WifiStatus(true, false, null, null, "nmcli", FormatError($"Could not connect to '{ssid}'", result));

        var status = await GetNmcliStatusAsync(nmcli, cancellationToken).ConfigureAwait(false);
        return status with { Message = $"Connected to {status.ConnectedSsid ?? ssid}." };
    }

    private async Task<WifiStatus> GetWpaStatusAsync(string wpaCli, string iface, CancellationToken cancellationToken)
    {
        var result = await RunProcessAsync(wpaCli, ["-i", iface, "status"], cancellationToken).ConfigureAwait(false);
        if (result.ExitCode != 0)
            return new WifiStatus(true, false, null, null, "wpa_cli", FormatError("Unable to read Wi-Fi status", result));

        var status = ParseWpaStatus(result.StdOut);
        if (status.IsConnected && string.IsNullOrWhiteSpace(status.IpAddress))
        {
            var ip = await GetLocalIpAddressAsync(cancellationToken).ConfigureAwait(false);
            if (!string.IsNullOrWhiteSpace(ip)) status = status with { IpAddress = ip };
        }
        return status;
    }

    private async Task<IReadOnlyList<WifiNetwork>> ScanWpaCliAsync(string wpaCli, string iface, CancellationToken cancellationToken)
    {
        var scan = await RunProcessAsync(wpaCli, ["-i", iface, "scan"], cancellationToken).ConfigureAwait(false);
        if (scan.ExitCode != 0)
            throw new InvalidOperationException(FormatError("Wi-Fi scan failed", scan));

        // Give wpa_supplicant a moment to complete the scan before reading results.
        await Task.Delay(TimeSpan.FromMilliseconds(1200), cancellationToken).ConfigureAwait(false);

        var statusResult = await RunProcessAsync(wpaCli, ["-i", iface, "status"], cancellationToken).ConfigureAwait(false);
        var connectedSsid = statusResult.ExitCode == 0 ? ParseWpaStatus(statusResult.StdOut).ConnectedSsid : null;

        var saved = new HashSet<string>(StringComparer.Ordinal);
        var listResult = await RunProcessAsync(wpaCli, ["-i", iface, "list_networks"], cancellationToken).ConfigureAwait(false);
        if (listResult.ExitCode == 0)
        {
            foreach (var (_, ssid) in ParseWpaNetworks(listResult.StdOut))
                saved.Add(ssid);
        }

        var results = await RunProcessAsync(wpaCli, ["-i", iface, "scan_results"], cancellationToken).ConfigureAwait(false);
        if (results.ExitCode != 0)
            throw new InvalidOperationException(FormatError("Failed to read Wi-Fi scan results", results));

        return ParseWpaScanResults(results.StdOut, connectedSsid, saved);
    }

    private async Task<WifiStatus> ConnectWpaCliAsync(string wpaCli, string iface, string ssid, string password, bool isHidden, CancellationToken cancellationToken)
    {
        string? networkId = null;
        var listResult = await RunProcessAsync(wpaCli, ["-i", iface, "list_networks"], cancellationToken).ConfigureAwait(false);
        if (listResult.ExitCode != 0)
            return new WifiStatus(true, false, null, null, "wpa_cli", FormatError("Cannot access Wi-Fi networks", listResult));

        var existing = ParseWpaNetworks(listResult.StdOut).FirstOrDefault(n => string.Equals(n.Ssid, ssid, StringComparison.Ordinal));
        if (!string.IsNullOrEmpty(existing.Id))
        {
            networkId = existing.Id;
        }
        else
        {
            var addResult = await RunProcessAsync(wpaCli, ["-i", iface, "add_network"], cancellationToken).ConfigureAwait(false);
            if (addResult.ExitCode != 0 || !int.TryParse(addResult.StdOut.Trim(), out _))
                return new WifiStatus(true, false, null, null, "wpa_cli", FormatError("Failed to add Wi-Fi profile", addResult));
            networkId = addResult.StdOut.Trim();
        }

        var ssidSet = await RunProcessAsync(wpaCli, ["-i", iface, "set_network", networkId, "ssid", QuoteWpaValue(ssid)], cancellationToken).ConfigureAwait(false);
        if (ssidSet.ExitCode != 0 || !IsWpaOk(ssidSet.StdOut))
            return new WifiStatus(true, false, null, null, "wpa_cli", FormatError("Failed to set network name", ssidSet));

        if (isHidden)
            await RunProcessAsync(wpaCli, ["-i", iface, "set_network", networkId, "scan_ssid", "1"], cancellationToken).ConfigureAwait(false);

        if (string.IsNullOrEmpty(password))
        {
            var openSet = await RunProcessAsync(wpaCli, ["-i", iface, "set_network", networkId, "key_mgmt", "NONE"], cancellationToken).ConfigureAwait(false);
            if (openSet.ExitCode != 0 || !IsWpaOk(openSet.StdOut))
                return new WifiStatus(true, false, null, null, "wpa_cli", FormatError("Failed to configure open network", openSet));
        }
        else
        {
            if (password.Length is < 8 or > 63)
                return new WifiStatus(true, false, null, null, "wpa_cli", "WPA2 passwords must be 8–63 characters.");

            await RunProcessAsync(wpaCli, ["-i", iface, "set_network", networkId, "key_mgmt", "WPA-PSK"], cancellationToken).ConfigureAwait(false);
            var pskSet = await RunProcessAsync(wpaCli, ["-i", iface, "set_network", networkId, "psk", QuoteWpaValue(password)], cancellationToken).ConfigureAwait(false);
            if (pskSet.ExitCode != 0 || !IsWpaOk(pskSet.StdOut))
                return new WifiStatus(true, false, null, null, "wpa_cli", FormatError("Failed to set Wi-Fi password", pskSet));
        }

        await RunProcessAsync(wpaCli, ["-i", iface, "enable_network", networkId], cancellationToken).ConfigureAwait(false);
        await RunProcessAsync(wpaCli, ["-i", iface, "select_network", networkId], cancellationToken).ConfigureAwait(false);

        WifiStatus lastStatus = new(true, false, null, null, "wpa_cli", "Connecting…");
        for (var attempt = 0; attempt < 15; attempt++)
        {
            await Task.Delay(TimeSpan.FromSeconds(1), cancellationToken).ConfigureAwait(false);
            var statusResult = await RunProcessAsync(wpaCli, ["-i", iface, "status"], cancellationToken).ConfigureAwait(false);
            if (statusResult.ExitCode != 0) continue;

            lastStatus = ParseWpaStatus(statusResult.StdOut);
            if (lastStatus.IsConnected && string.Equals(lastStatus.ConnectedSsid, ssid, StringComparison.Ordinal))
            {
                await RunProcessAsync(wpaCli, ["-i", iface, "save_config"], cancellationToken).ConfigureAwait(false);
                if (string.IsNullOrWhiteSpace(lastStatus.IpAddress))
                {
                    var ip = await GetLocalIpAddressAsync(cancellationToken).ConfigureAwait(false);
                    if (!string.IsNullOrWhiteSpace(ip)) lastStatus = lastStatus with { IpAddress = ip };
                }
                return lastStatus with { Message = $"Connected to {ssid}." };
            }
        }

        return lastStatus with { Message = $"Timed out connecting to '{ssid}'. Check the password and signal strength." };
    }

    private async Task<string?> GetLocalIpAddressAsync(CancellationToken cancellationToken)
    {
        var result = await RunProcessAsync("hostname", ["-I"], cancellationToken).ConfigureAwait(false);
        if (result.ExitCode != 0) return null;
        return result.StdOut
            .Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .FirstOrDefault(ip => !ip.Contains(':'));
    }

    private static bool IsWpaOk(string stdout) =>
        stdout.Trim().Equals("OK", StringComparison.OrdinalIgnoreCase);

    private static string FormatError(string prefix, ProcessResult result)
    {
        var detail = string.IsNullOrWhiteSpace(result.StdErr) ? result.StdOut.Trim() : result.StdErr.Trim();
        if (detail.Contains("Failed to connect to non-global ctrl_ifname", StringComparison.OrdinalIgnoreCase)
            || detail.Contains("Permission denied", StringComparison.OrdinalIgnoreCase))
        {
            return $"{prefix}: permission denied accessing Wi-Fi service. Add your user to the 'netdev' group or run with wpa_cli access.";
        }
        return string.IsNullOrWhiteSpace(detail) ? prefix : $"{prefix}: {detail}";
    }

    private sealed record ProcessResult(int ExitCode, string StdOut, string StdErr);

    private static async Task<ProcessResult> RunProcessAsync(
        string fileName,
        IReadOnlyList<string> args,
        CancellationToken cancellationToken,
        int timeoutSeconds = CommandTimeoutSeconds)
    {
        using var process = new Process
        {
            StartInfo = new ProcessStartInfo
            {
                FileName = fileName,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true,
            }
        };
        foreach (var arg in args)
            process.StartInfo.ArgumentList.Add(arg);

        using var linked = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        linked.CancelAfter(TimeSpan.FromSeconds(timeoutSeconds));

        try
        {
            if (!process.Start())
                return new ProcessResult(-1, "", $"Could not start {fileName}.");

            var stdoutTask = process.StandardOutput.ReadToEndAsync(linked.Token);
            var stderrTask = process.StandardError.ReadToEndAsync(linked.Token);
            await process.WaitForExitAsync(linked.Token).ConfigureAwait(false);
            var stdout = await stdoutTask.ConfigureAwait(false);
            var stderr = await stderrTask.ConfigureAwait(false);
            return new ProcessResult(process.ExitCode, stdout, stderr);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            try { process.Kill(entireProcessTree: true); } catch { }
            return new ProcessResult(-1, "", $"{Path.GetFileName(fileName)} timed out.");
        }
        catch (OperationCanceledException)
        {
            try { process.Kill(entireProcessTree: true); } catch { }
            throw;
        }
        catch (Exception error)
        {
            return new ProcessResult(-1, "", error.Message);
        }
    }

    // ---- Pure static parsers (unit-tested without Linux Wi-Fi hardware) ----

    public static string? ParseNmcliWifiDevice(string output)
    {
        foreach (var line in output.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var fields = SplitNmcliEscapedLine(line);
            if (fields.Count >= 2 && string.Equals(fields[1], "wifi", StringComparison.OrdinalIgnoreCase))
                return fields[0];
        }
        return null;
    }

    public static List<string> SplitNmcliEscapedLine(string line)
    {
        var fields = new List<string>();
        var current = new StringBuilder();
        for (var i = 0; i < line.Length; i++)
        {
            var ch = line[i];
            if (ch == '\\' && i + 1 < line.Length)
            {
                current.Append(line[++i]);
                continue;
            }
            if (ch == ':')
            {
                fields.Add(current.ToString());
                current.Clear();
                continue;
            }
            current.Append(ch);
        }
        fields.Add(current.ToString());
        return fields;
    }

    public static IReadOnlyList<WifiNetwork> ParseNmcliWifiList(string output, IReadOnlySet<string>? savedSsids = null)
    {
        var bySsid = new Dictionary<string, WifiNetwork>(StringComparer.Ordinal);
        foreach (var rawLine in output.Split('\n', StringSplitOptions.RemoveEmptyEntries))
        {
            var line = rawLine.TrimEnd('\r');
            var fields = SplitNmcliEscapedLine(line);
            if (fields.Count < 4) continue;

            var inUse = fields[0].Trim() == "*";
            var ssid = fields[1];
            if (string.IsNullOrWhiteSpace(ssid)) continue;
            var signal = int.TryParse(fields[2].Trim(), out var parsed) ? Math.Clamp(parsed, 0, 100) : 0;
            var security = string.IsNullOrWhiteSpace(fields[3]) || fields[3].Trim() == "--" ? "Open" : fields[3].Trim();
            var isSaved = savedSsids?.Contains(ssid) == true;

            var candidate = new WifiNetwork(ssid, signal, security, inUse, isSaved);
            if (!bySsid.TryGetValue(ssid, out var existing)
                || (candidate.IsConnected && !existing.IsConnected)
                || (candidate.IsConnected == existing.IsConnected && candidate.SignalPercent > existing.SignalPercent))
            {
                bySsid[ssid] = candidate;
            }
        }

        return bySsid.Values
            .OrderByDescending(n => n.IsConnected)
            .ThenByDescending(n => n.SignalPercent)
            .ThenBy(n => n.Ssid, StringComparer.OrdinalIgnoreCase)
            .ToArray();
    }

    public static WifiStatus ParseWpaStatus(string output)
    {
        string? state = null;
        string? ssid = null;
        string? ip = null;

        foreach (var rawLine in output.Split('\n', StringSplitOptions.RemoveEmptyEntries))
        {
            var line = rawLine.Trim();
            var sep = line.IndexOf('=');
            if (sep <= 0) continue;
            var key = line[..sep];
            var value = line[(sep + 1)..];
            switch (key)
            {
                case "wpa_state": state = value; break;
                case "ssid": ssid = value; break;
                case "ip_address": ip = value; break;
            }
        }

        var connected = string.Equals(state, "COMPLETED", StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrEmpty(ssid);
        return new WifiStatus(
            true,
            connected,
            connected ? ssid : null,
            connected ? ip : null,
            "wpa_cli",
            connected ? null : (state is null ? "Not connected." : $"State: {state}"));
    }

    public static IReadOnlyList<(string Id, string Ssid)> ParseWpaNetworks(string output)
    {
        var result = new List<(string Id, string Ssid)>();
        var lines = output.Split('\n', StringSplitOptions.RemoveEmptyEntries);
        foreach (var rawLine in lines.Skip(1))
        {
            var parts = rawLine.TrimEnd('\r').Split('\t');
            if (parts.Length >= 2 && !string.IsNullOrWhiteSpace(parts[0]) && !string.IsNullOrEmpty(parts[1]))
                result.Add((parts[0].Trim(), parts[1]));
        }
        return result;
    }

    public static IReadOnlyList<WifiNetwork> ParseWpaScanResults(
        string output,
        string? connectedSsid = null,
        IReadOnlySet<string>? savedSsids = null)
    {
        var bySsid = new Dictionary<string, WifiNetwork>(StringComparer.Ordinal);
        var lines = output.Split('\n', StringSplitOptions.RemoveEmptyEntries);
        foreach (var rawLine in lines.Skip(1))
        {
            var parts = rawLine.TrimEnd('\r').Split('\t');
            if (parts.Length < 5) continue;

            var signalDbm = int.TryParse(parts[2].Trim(), out var dbm) ? dbm : -100;
            var signalPercent = SignalDbmToPercent(signalDbm);
            var flags = parts[3];
            var ssid = parts[4];
            if (string.IsNullOrWhiteSpace(ssid)) continue;

            var security = ParseWpaSecurity(flags);
            var isConnected = connectedSsid is not null && string.Equals(ssid, connectedSsid, StringComparison.Ordinal);
            var isSaved = savedSsids?.Contains(ssid) == true;

            var candidate = new WifiNetwork(ssid, signalPercent, security, isConnected, isSaved);
            if (!bySsid.TryGetValue(ssid, out var existing)
                || (candidate.IsConnected && !existing.IsConnected)
                || (candidate.IsConnected == existing.IsConnected && candidate.SignalPercent > existing.SignalPercent))
            {
                bySsid[ssid] = candidate;
            }
        }

        return bySsid.Values
            .OrderByDescending(n => n.IsConnected)
            .ThenByDescending(n => n.SignalPercent)
            .ThenBy(n => n.Ssid, StringComparer.OrdinalIgnoreCase)
            .ToArray();
    }

    public static int SignalDbmToPercent(int dbm) => dbm switch
    {
        <= -100 => 0,
        >= -50 => 100,
        _ => 2 * (dbm + 100)
    };

    public static string ParseWpaSecurity(string flags)
    {
        if (string.IsNullOrWhiteSpace(flags)) return "Open";
        if (flags.Contains("WPA3", StringComparison.OrdinalIgnoreCase)) return "WPA3";
        if (flags.Contains("WPA2", StringComparison.OrdinalIgnoreCase)) return "WPA2";
        if (flags.Contains("WPA", StringComparison.OrdinalIgnoreCase)) return "WPA";
        if (flags.Contains("WEP", StringComparison.OrdinalIgnoreCase)) return "WEP";
        return "Open";
    }

    public static string QuoteWpaValue(string value)
    {
        var escaped = value.Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("\"", "\\\"", StringComparison.Ordinal);
        return $"\"{escaped}\"";
    }
}
