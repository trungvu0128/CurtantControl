using Avalonia;
using Avalonia.Controls;
using Avalonia.VisualTree;
using Avalonia.Headless;
using Avalonia.Media.Imaging;
using CurtantControl.ViewModels;
using CurtantControl.Views;

internal static class UiPreview
{
    public static void VerifyWindowClose()
    {
        AppBuilder.Configure<CurtantControl.App>().UseSkia()
            .UseHeadless(new AvaloniaHeadlessPlatformOptions { UseHeadlessDrawing = false })
            .WithInterFont().SetupWithoutStarting();
        foreach (var stuck in new[] { false, true })
        {
            var camera = new HangingCameraPreview();
            var catalog = new FakeCameraCatalog { Devices = stuck ? [new("stuck", "Stuck preview")] : [] };
            var output = new RecordingOutput();
            var relays = new CurtantControl.Services.Relays.CurtainRelayController(output, TimeSpan.FromSeconds(3), TimeSpan.FromMilliseconds(5));
            var vm = new MainViewModel(new(), relays, cameraCatalog: catalog, cameraFactory: _ => camera,
                paletteStore: new PreviewPaletteStore());
            vm.EnterUserModeCommand.Execute(null);
            var window = new MainWindow { DataContext = vm };
            var closed = false;
            window.Closed += (_, _) => closed = true;
            window.Show();
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            window.Close();
            window.Close(); // Repeated Stop while closing must not skip hardware cleanup.
            var timer = System.Diagnostics.Stopwatch.StartNew();
            while (!closed && timer.Elapsed < TimeSpan.FromSeconds(5))
            {
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                Thread.Sleep(5);
            }
            if (!closed || window.IsVisible || !output.AllOff || !output.Disposed)
                throw new InvalidOperationException("Close request left a window or unreleased relay output.");
            if (stuck && !camera.Started.Task.IsCompleted) throw new InvalidOperationException("Stuck camera scenario never started.");
            camera.Completion.TrySetResult();
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
        }
        Console.WriteLine("Verified window closes after synchronous cleanup and stuck camera; repeated Stop never skips relay release.");
    }

    public static void RenderWifi(string path, bool showKeyboard, int width = 800, int height = 480)
    {
        AppBuilder.Configure<CurtantControl.App>().UseSkia()
            .UseHeadless(new AvaloniaHeadlessPlatformOptions { UseHeadlessDrawing = false })
            .WithInterFont().SetupWithoutStarting();
        var viewModel = new MainViewModel(new CurtantControl.Services.PhotoboothSettings { CurtainOrderFrontToBack = [4, 3, 2, 1] },
            orderStore: new MemoryOrderStore(), cameraCatalog: new FakeCameraCatalog(),
            cameraFactory: new FakeCameraRig().Create, paletteStore: new PreviewPaletteStore(),
            wifiService: new PreviewWifiService());
        viewModel.EnterDeveloperModeCommand.Execute(null);
        viewModel.OpenWifiCommand.Execute(null);
        var deadline = System.Diagnostics.Stopwatch.StartNew();
        while (viewModel.IsWifiBusy && deadline.Elapsed < TimeSpan.FromSeconds(5))
        {
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            Thread.Sleep(5);
        }
        if (showKeyboard)
        {
            viewModel.SelectWifiNetworkCommand.Execute(viewModel.WifiNetworks[1]);
            viewModel.Keyboard.TypeKeyCommand.Execute("p");
            viewModel.Keyboard.TypeKeyCommand.Execute("a");
            viewModel.Keyboard.TypeKeyCommand.Execute("s");
            viewModel.Keyboard.TypeKeyCommand.Execute("s");
        }
        var window = new MainWindow { DataContext = viewModel, Width = width, Height = height, WindowState = WindowState.Normal };
        window.Show();
        Avalonia.Threading.Dispatcher.UIThread.RunJobs();
        using var frame = window.CaptureRenderedFrame() ?? throw new InvalidOperationException("No rendered frame captured.");
        var dir = Path.GetDirectoryName(Path.GetFullPath(path));
        if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
        frame.Save(path);
        window.Close();
        Console.WriteLine($"Rendered {path} ({width}x{height})");
    }

    private sealed class PreviewWifiService : CurtantControl.Services.IWifiService
    {
        public Task<CurtantControl.Services.WifiStatus> GetStatusAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult(new CurtantControl.Services.WifiStatus(true, true, "Studio-5G", "192.168.1.42", "wpa_cli"));

        public Task<IReadOnlyList<CurtantControl.Services.WifiNetwork>> ScanAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult<IReadOnlyList<CurtantControl.Services.WifiNetwork>>(new[]
            {
                new CurtantControl.Services.WifiNetwork("Studio-5G", 92, "WPA2", IsConnected: true, IsSaved: true),
                new CurtantControl.Services.WifiNetwork("Photobooth-2.4G", 76, "WPA2", IsConnected: false, IsSaved: false),
                new CurtantControl.Services.WifiNetwork("Guest-WiFi", 58, "Open", IsConnected: false, IsSaved: false),
            });

        public Task<CurtantControl.Services.WifiStatus> ConnectAsync(string ssid, string password, bool isHidden = false, CancellationToken cancellationToken = default) =>
            Task.FromResult(new CurtantControl.Services.WifiStatus(true, true, ssid, "192.168.1.42", "wpa_cli"));

        public Task<CurtantControl.Services.WifiStatus> DisconnectAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult(new CurtantControl.Services.WifiStatus(true, false, null, null, "wpa_cli"));
    }

    public static void Render(string path, bool settingsScreen = false, int width = 1280, int height = 760, bool liveSample = false, bool hoverReconnect = false, string mode = "developer", bool hoverCurtain = false, bool verifyModeHold = false, bool nearestRelayOne = false, bool razrII = false, bool razrSetup = false, bool setupBottom = false, bool modelChooser = false, bool verifyRazrState = false, bool pinDialog = false, bool showUpdates = false, bool showStartupUpdate = false, string? razr3 = null, string? razrPreviewPhoto = null, bool verifyFixedTheme = false, (string Name, string Path)? roomArtworkCheck = null)
    {
        AppBuilder.Configure<CurtantControl.App>().UseSkia()
            .UseHeadless(new AvaloniaHeadlessPlatformOptions { UseHeadlessDrawing = false })
            .WithInterFont().SetupWithoutStarting();
        var updates = new FakeUpdates();
        if (showUpdates) updates.Result.TrySetResult(CurtantControl.Services.GitHubAppUpdates.ParseRelease(UpdateChecks.ReleaseJson(), "0.10.5"));
        var viewModel = new MainViewModel(new CurtantControl.Services.PhotoboothSettings
            { CurtainOrderFrontToBack = nearestRelayOne ? [1, 2, 3, 4] : [4, 3, 2, 1], ActivationMilliseconds = razr3 is null ? 500 : 25 },
            orderStore: new MemoryOrderStore(), cameraCatalog: new FakeCameraCatalog(),
            cameraFactory: new FakeCameraRig().Create, paletteStore: new PreviewPaletteStore(),
            updateService: showUpdates || showStartupUpdate ? updates : null);
        if (mode == "developer") viewModel.EnterDeveloperModeCommand.Execute(null);
        if (mode == "user") viewModel.EnterUserModeCommand.Execute(null);
        if (razr3 is not null)
        {
            viewModel.EnterDeveloperModeCommand.Execute(null);
            viewModel.OpenRazrSettingsCommand.Execute(null);
            viewModel.EnterRazr3Command.Execute(null);
            if (razr3 == "settings") viewModel.OpenSettingsCommand.Execute(null);
            if (mode == "user") viewModel.EnterUserModeCommand.Execute(null);
            if (razr3 == "screen") viewModel.SelectRazr3SceneCommand.Execute(viewModel.Razr3Backgrounds[2]);
        }
        if (razrII || razrSetup)
        {
            viewModel.EnterDeveloperModeCommand.Execute(null);
            viewModel.OpenRazrSettingsCommand.Execute(null);
            viewModel.EnterRazrIICommand.Execute(null);
            if (mode == "user") viewModel.EnterUserModeCommand.Execute(null);
            if (razrSetup) viewModel.OpenCameraSettingsCommand.Execute(null);
        }
        var selection = viewModel.SelectCurtainCommand.ExecuteAsync(viewModel.Curtains[1]);
        var deadline = System.Diagnostics.Stopwatch.StartNew();
        while (!selection.IsCompleted && deadline.Elapsed < TimeSpan.FromSeconds(5))
        {
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            Thread.Sleep(5);
        }
        if (!selection.IsCompleted) throw new TimeoutException("Preview selection did not complete.");
        selection.GetAwaiter().GetResult();
        if (settingsScreen)
        {
            viewModel.OpenSettingsCommand.Execute(null);
            viewModel.CurtainSettings.SaveCommand.Execute(null);
        }
        if (modelChooser) viewModel.OpenRazrSettingsCommand.Execute(null);
        if (showUpdates)
        {
            var checking = viewModel.CheckForUpdatesOnStartupAsync();
            while (!checking.IsCompleted)
            {
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                Thread.Sleep(5);
            }
            checking.GetAwaiter().GetResult();
            viewModel.OpenUpdatesCommand.Execute(null);
        }
        if (pinDialog)
        {
            if (mode == "user") viewModel.OpenRazrSettingsCommand.Execute(null);
            else viewModel.EditSwitchPinCommand.Execute(null);
        }
        var window = new MainWindow
        {
            DataContext = viewModel, Width = width, Height = height, WindowState = WindowState.Normal,
            WindowDecorations = WindowDecorations.None
        };
        window.Show();
        if (roomArtworkCheck is { } room)
        {
            viewModel.EnterDeveloperModeCommand.Execute(null);
            viewModel.OpenCameraSettingsCommand.Execute(null);
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            window.UpdateLayout();
            var settings = window.GetVisualDescendants().OfType<RazrIISettingsView>().Single();
            var names = settings.GetVisualDescendants().OfType<ComboBox>().Single(box =>
                Avalonia.Automation.AutomationProperties.GetName(box) == "Position1Name");
            names.SetCurrentValue(ComboBox.SelectedItemProperty, viewModel.CameraPositionChoices.Single(c => c.Name == room.Name));
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            if (viewModel.FirstCameraPosition?.Name == room.Name)
                throw new InvalidOperationException("The room name was applied before saving Settings.");
            viewModel.SaveRazrSettingsCommand.Execute(null);
            viewModel.CancelRazrSettingsCommand.Execute(null);
            viewModel.EnterUserModeCommand.Execute(null);
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            window.UpdateLayout();
            var card = window.GetVisualDescendants().OfType<RazrIIView>().Single().FindControl<Button>("FirstRoomCard")!;
            var art = card.GetVisualDescendants().OfType<RoomArtwork>().Single();
            if (viewModel.FirstCameraPosition?.Name != room.Name || art.ImagePath != room.Path || art.Source is null)
                throw new InvalidOperationException("The saved name did not resolve to its configured JSON artwork.");
            Console.WriteLine("Verified the Settings name picker, saved room name, and rendered JSON artwork.");
        }
        if (razr3 is not null && !pinDialog)
        {
            var activeView = window.GetVisualDescendants().OfType<UserControl>().Single(view =>
                view.IsEffectivelyVisible && (view is UserPhotoboothView || view is Razr3SettingsView));
            if (razr3 == "settings")
            {
                var anglesAndWait = activeView.GetVisualDescendants().OfType<NumericUpDown>().Select(input => input.Value);
                if (!anglesAndWait.SequenceEqual([70m, 180m, 3m]))
                    throw new InvalidOperationException("RAZR 3 Settings should show both default angles and the wait time.");
                var simulate = activeView.FindControl<CheckBox>("Razr3Simulation")!;
                var confirmation = activeView.FindControl<CheckBox>("Razr3CalibrationConfirmation")!;
                if (confirmation.IsVisible) throw new InvalidOperationException("Hardware confirmation is visible in simulation.");
                simulate.IsChecked = false;
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                if (!confirmation.IsVisible) throw new InvalidOperationException("Hardware mode needs visible calibration confirmation.");
                simulate.IsChecked = true;
                var lists = activeView.GetVisualDescendants().OfType<ComboBox>().ToArray();
                if (!lists.Select(list => (list.SelectedItem as CurtantControl.Services.CurtainColorPreset)?.Key)
                    .SequenceEqual(["white", "blue", "green", "purple", "gray"]))
                    throw new InvalidOperationException("RAZR 3 settings show the wrong configured colors.");
                lists[2].SelectedItem = viewModel.Razr3Colors.Single(color => color.Key == "pink");
                if (viewModel.Razr3Draft.M2Color != "pink") throw new InvalidOperationException("Color edit did not update the draft.");
                lists[2].SelectedItem = viewModel.Razr3Colors.Single(color => color.Key == "green");
            }
            else
            {
                var start = activeView.GetVisualDescendants().OfType<Button>().Single(button => button.Name == "PhotoboothStartButton");
                var outside = activeView.GetVisualDescendants().OfType<Button>().Single(button => button.Name == "OpenLandscapeButton");
                var preview = activeView.GetVisualDescendants().OfType<Border>().Single(border => border.Name == "CameraPreview");
                var startOrigin = start.TranslatePoint(default, activeView)!.Value;
                var outsideOrigin = outside.TranslatePoint(default, activeView)!.Value;
                var previewOrigin = preview.TranslatePoint(default, activeView)!.Value;
                if (Math.Abs(startOrigin.Y - outsideOrigin.Y) > 1 || startOrigin.X >= outsideOrigin.X || startOrigin.Y >= previewOrigin.Y)
                    throw new InvalidOperationException("RAZR 3 Start and Open landscape must sit side by side above the camera preview.");
                if (razr3 == "landscape-focus")
                {
                    outside.Focus(Avalonia.Input.NavigationMethod.Tab);
                    Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                    if (!outside.IsFocused || outside.BorderBrush is not Avalonia.Media.ISolidColorBrush focusBrush ||
                        focusBrush.Color != Avalonia.Media.Color.Parse("#BCEAF7"))
                        throw new InvalidOperationException("Open landscape must show its rounded keyboard focus border.");
                    outside.Command!.Execute(outside.CommandParameter);
                    Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                    if (!outside.IsFocused || !outside.Classes.Contains("selected") ||
                        outside.BorderBrush is not Avalonia.Media.ISolidColorBrush selectionBrush ||
                        selectionBrush.Color != Avalonia.Media.Color.Parse("#FF3038"))
                        throw new InvalidOperationException("Selected Open landscape must keep its red outline while focused.");
                }
                if (razr3 == "demo")
                {
                    foreach (var scene in new[] { viewModel.Razr3Outside, viewModel.Razr3Backgrounds[2], viewModel.Razr3Backgrounds[3], viewModel.Razr3Backgrounds[0] })
                    {
                        var choice = activeView.GetVisualDescendants().OfType<Button>().Single(button => button.CommandParameter == scene);
                        choice.Command!.Execute(choice.CommandParameter);
                        if (!start.IsEnabled) throw new InvalidOperationException("Start stayed disabled after staging a scene.");
                        start.Command!.Execute(null);
                        var timer = System.Diagnostics.Stopwatch.StartNew();
                        while (viewModel.IsMoving && timer.Elapsed < TimeSpan.FromSeconds(5))
                        {
                            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                            Thread.Sleep(5);
                        }
                        if (viewModel.Status != "Ready") throw new InvalidOperationException($"RAZR 3 did not complete {scene.Name}: {viewModel.Status}");
                    }
                    Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path))!);
                    File.WriteAllLines(Path.ChangeExtension(path, ".log"), viewModel.ActivityLog.Reverse());
                }
                else if (!start.IsEnabled) throw new InvalidOperationException("The small RAZR 3 screen does not expose Start for the selected scene.");
            }
        }
        if (showStartupUpdate && !window.GetVisualDescendants().OfType<TextBlock>().Any(text =>
                text.Text == "Checking for updates…" && text.IsEffectivelyVisible))
            throw new InvalidOperationException("The startup update banner is not visible on the opened window.");
        if (verifyRazrState)
        {
            viewModel.OpenCameraSettingsCommand.Execute(null);
            viewModel.RazrDraft.SettleSeconds = 0;
            viewModel.SaveRazrSettingsCommand.Execute(null);
            viewModel.CancelRazrSettingsCommand.Execute(null);
            var screen = window.GetVisualDescendants().OfType<RazrIIView>().Single();
            var firstCard = screen.FindControl<Button>("FirstRoomCard")!;
            var secondCard = screen.FindControl<Button>("SecondRoomCard")!;
            var state = screen.FindControl<Button>("RoomStateButton")!;
            var indicator = screen.FindControl<ProgressBar>("RoomMovementIndicator")!;
            window.UpdateLayout();
            var preview = screen.FindControl<Border>("RazrIICameraPreview")!;
            Rect OnWindow(Control control) => control.TranslatePoint(new Rect(control.Bounds.Size).TopLeft, window) is { } origin
                && control.TranslatePoint(new Rect(control.Bounds.Size).BottomRight, window) is { } end
                ? new Rect(origin, end)
                : throw new InvalidOperationException("RAZR II control is outside the rendered window.");
            var firstBounds = OnWindow(firstCard);
            if (firstCard.GetVisualDescendants().OfType<RoomArtwork>().Single().Source is null)
                throw new InvalidOperationException("The room card did not load the artwork assigned to its name.");
            var secondBounds = OnWindow(secondCard);
            var previewBounds = OnWindow(preview);
            var stateBounds = OnWindow(state);
            var camera = OnWindow(screen.FindControl<BrandLogo>("RoomCameraIcon")!);
            var roomGapCenter = (firstBounds.Right + secondBounds.X) / 2;
            if (Math.Abs(camera.Center.X - roomGapCenter) > 1)
                throw new InvalidOperationException("The camera illustration must be centered over the room gap.");
            if (firstBounds.Right >= secondBounds.X || secondBounds.Right >= previewBounds.X
                || previewBounds.Y >= firstBounds.Y
                || Math.Abs(firstBounds.Bottom - stateBounds.Bottom) > 1)
                throw new InvalidOperationException("RAZR II needs side-by-side rooms, a raised preview, and aligned bottom edges.");
            var stateBottom = state.TranslatePoint(new Point(0, state.Bounds.Height), window)!.Value.Y;
            var modeCorner = screen.FindControl<Border>("ModeHoldArea")!;
            if (stateBottom > modeCorner.TranslatePoint(default, window)!.Value.Y)
                throw new InvalidOperationException("STATE overlaps the bottom-right mode gesture.");
            void Tap(Button button)
            {
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                window.UpdateLayout();
                var point = button.TranslatePoint(new Point(button.Bounds.Width / 2, button.Bounds.Height / 2), window)!.Value;
                window.MouseDown(point, Avalonia.Input.MouseButton.Left);
                window.MouseUp(point, Avalonia.Input.MouseButton.Left);
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            }
            Tap(secondCard);
            if (!secondCard.Classes.Contains("selected") || !state.IsEnabled || viewModel.IsMoving)
                throw new InvalidOperationException("Touching a room must stage it before STATE.");
            Tap(state);
            var applying = viewModel.StartBackgroundCommand.ExecutionTask
                ?? throw new InvalidOperationException("Touching STATE did not start the staged room.");
            if (!viewModel.IsMoving || state.IsEnabled || firstCard.IsEffectivelyEnabled || !indicator.IsEffectivelyVisible)
                throw new InvalidOperationException("STATE must lock the room controls and show a busy indicator.");
            var timer = System.Diagnostics.Stopwatch.StartNew();
            while (!applying.IsCompleted && timer.Elapsed < TimeSpan.FromSeconds(5))
            {
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                Thread.Sleep(5);
            }
            if (!applying.IsCompleted) throw new TimeoutException("Camera simulation did not finish.");
            applying.GetAwaiter().GetResult();
            viewModel.OpenCameraSettingsCommand.Execute(null);
            viewModel.CancelRazrSettingsCommand.Execute(null);
            viewModel.OpenCameraSettingsCommand.Execute(null);
            viewModel.SaveRazrSettingsCommand.Execute(null);
            viewModel.CancelRazrSettingsCommand.Execute(null);
            viewModel.SelectCameraPositionCommand.Execute(viewModel.CameraPositions[0]);
            viewModel.SelectCameraPositionCommand.Execute(viewModel.CameraPositions[1]);
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            window.UpdateLayout();
            if (!secondCard.Classes.Contains("selected") || viewModel.CanStart || indicator.IsEffectivelyVisible
                || secondCard.BorderBrush?.ToString() != Avalonia.Media.Brush.Parse("#FF3B46").ToString())
                throw new InvalidOperationException("Razr II selected border or applied STATE guard was lost.");
            if (razrPreviewPhoto is not null)
            {
                Tap(firstCard);
                using var photo = File.OpenRead(razrPreviewPhoto);
                viewModel.CameraFrame = WriteableBitmap.DecodeToWidth(photo, 640);
                viewModel.CameraLive = true;
            }
            Console.WriteLine("Verified room touch targets, STATE and the red selection border.");
        }
        if (liveSample)
        {
            var pattern = new WriteableBitmap(new PixelSize(640, 360), new Vector(96, 96),
                Avalonia.Platform.PixelFormat.Bgra8888, Avalonia.Platform.AlphaFormat.Opaque);
            var pixels = new byte[640 * 360 * 4];
            for (var y = 0; y < 360; y++)
                for (var x = 0; x < 640; x++)
                {
                    var offset = (y * 640 + x) * 4;
                    pixels[offset] = (byte)(100 + x * 120 / 640);
                    pixels[offset + 1] = (byte)(50 + y * 150 / 360);
                    pixels[offset + 2] = (byte)(180 - x * 120 / 640);
                    pixels[offset + 3] = 255;
                }
            using (var locked = pattern.Lock())
                for (var row = 0; row < 360; row++)
                    System.Runtime.InteropServices.Marshal.Copy(pixels, row * 640 * 4, locked.Address + row * locked.RowBytes, 640 * 4);
            viewModel.CameraFrame = pattern;
            viewModel.CameraLive = true;
            viewModel.CameraStatus = "Layout test pattern · not a live camera";
        }
        if (hoverCurtain)
        {
            var button = window.GetVisualDescendants().OfType<Button>().First(b => b.Classes.Contains("photo") && b.Classes.Contains("selected"));
            var point = button.TranslatePoint(new Point(button.Bounds.Width / 2, button.Bounds.Height / 2), window)!.Value;
            window.MouseMove(point);
        }
        if (hoverReconnect)
        {
            var previewWait = System.Diagnostics.Stopwatch.StartNew();
            while (viewModel.IsBackgroundPreviewVisible && previewWait.Elapsed < TimeSpan.FromSeconds(3))
            {
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                Thread.Sleep(5);
            }
            var button = window.GetVisualDescendants().OfType<Button>().Single(b => b.Name == "ReconnectCameraButton" && b.GetVisualAncestors().OfType<Control>().All(c => c.IsVisible));
            var point = button.TranslatePoint(new Point(button.Bounds.Width / 2, button.Bounds.Height / 2), window)!.Value;
            window.MouseMove(point);
        }
        if (setupBottom)
        {
            foreach (var expander in window.GetVisualDescendants().OfType<Expander>()) expander.IsExpanded = true;
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            window.UpdateLayout();
            var scroll = window.GetVisualDescendants().OfType<ScrollViewer>().Single(v => v.Name == "SetupScroll");
            scroll.Offset = new Vector(0, scroll.Extent.Height);
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
        }
        if (verifyFixedTheme && (window.ActualThemeVariant != Avalonia.Styling.ThemeVariant.Dark
            || window.GetVisualDescendants().OfType<Button>().Any(b => b.IsEffectivelyVisible
                && b.Content is "Dark mode" or "Light mode")))
            throw new InvalidOperationException("The app must use the fixed dark theme without a theme button.");
        using var frame = window.CaptureRenderedFrame()
            ?? throw new InvalidOperationException("No UI frame rendered.");
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path))!);
        frame.Save(path, new PngBitmapEncoderOptions());
        if (pinDialog && mode == "user")
        {
            void TapPin(string label)
            {
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                window.UpdateLayout();
                var button = window.GetVisualDescendants().OfType<PinDialogView>().Single()
                    .GetVisualDescendants().OfType<Button>().Single(b => b.Content?.ToString() == label);
                var point = button.TranslatePoint(new Point(button.Bounds.Width / 2, button.Bounds.Height / 2), window)!.Value;
                window.MouseDown(point, Avalonia.Input.MouseButton.Left);
                window.MouseUp(point, Avalonia.Input.MouseButton.Left);
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            }
            TapPin("9"); TapPin("←");
            if (viewModel.MaskedPin != "— — — —") throw new InvalidOperationException("Touch delete failed.");
            TapPin("Cancel");
            if (viewModel.IsPinDialogOpen || viewModel.IsModelSelectionOpen) throw new InvalidOperationException("Touch Cancel failed.");
            Avalonia.Threading.Dispatcher.UIThread.RunJobs();
            window.UpdateLayout();
            var switchButton = window.GetVisualDescendants().OfType<Button>()
                .Single(b => b.IsEffectivelyVisible && b.Content is "Switch Razr");
            var (buttonWidth, buttonHeight) = (switchButton.Bounds.Width, switchButton.Bounds.Height);
            Point OnWindow(double x, double y) => switchButton.TranslatePoint(new Point(x, y), window)!.Value;
            var center = OnWindow(buttonWidth / 2, buttonHeight / 2);
            var outside = OnWindow(-3, buttonHeight / 2);
            void EnsureSwitchClosed(string gesture)
            {
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                if (viewModel.IsPinDialogOpen || viewModel.IsModelSelectionOpen)
                    throw new InvalidOperationException($"Switch Razr opened after {gesture}.");
            }

            void TouchSwitch(Point press, Point release, string gesture)
            {
                using var contact = window.TouchBegin(press);
                EnsureSwitchClosed($"the press of {gesture}");
                if (press != release) window.TouchMove(contact, release);
                window.TouchEnd(contact, release);
            }

            foreach (var (point, location) in new[]
            {
                (outside, "left edge"),
                (OnWindow(buttonWidth + 3, buttonHeight / 2), "right edge"),
                (OnWindow(buttonWidth / 2, -3), "top edge"),
                (OnWindow(buttonWidth / 2, buttonHeight + 3), "bottom edge"),
                (OnWindow(1, 1), "outside the rounded corner"),
                (OnWindow(-160, buttonHeight / 2), "empty header"),
                (OnWindow(buttonWidth + 34, buttonHeight / 2), "adjacent logo")
            })
            {
                TouchSwitch(point, point, $"a tap at {location}");
                EnsureSwitchClosed($"a tap at {location}");
            }
            TouchSwitch(outside, center, "a drag into the button");
            EnsureSwitchClosed("a drag into the button");
            TouchSwitch(center, outside, "a drag out of the button");
            EnsureSwitchClosed("a drag out of the button");
            window.TouchBegin(center).Dispose();
            EnsureSwitchClosed("a cancelled touch");
            using (var first = window.TouchBegin(center))
            {
                TouchSwitch(center, center, "a second finger tap while the first is held");
                EnsureSwitchClosed("a second finger tap while the first is held");
                window.TouchEnd(first, outside);
                EnsureSwitchClosed("releasing the first finger outside the button");
            }

            TouchSwitch(center, center, "a tap inside the button");
            if (!viewModel.IsPinDialogOpen)
                throw new InvalidOperationException("Switch Razr did not open the PIN prompt from inside the button.");
            foreach (var digit in "1234") TapPin(digit.ToString());
            TapPin("OK");
            if (!viewModel.IsModelSelectionOpen || viewModel.IsPinDialogOpen) throw new InvalidOperationException("Touch PIN verification failed.");
            Console.WriteLine("Verified Switch Razr touch bounds, cancellation, multiple contacts and authenticated PIN chooser.");
        }
        if ((mode == "user" || mode == "developer") && liveSample && razr3 is null)
        {
            foreach (var preset in new CurtantControl.Services.CurtainPaletteStore().Load().Colors)
            {
                using var photo = CurtantControl.Services.BackgroundPreviewLoader.Load(preset.PreviewImage);
                if (photo is null) throw new InvalidOperationException($"Missing photo: {preset.Key}");
            }
            if (!viewModel.IsBackgroundPreviewVisible) throw new InvalidOperationException("Sample overlay was not displayed.");
            var wait = System.Diagnostics.Stopwatch.StartNew();
            while (viewModel.IsBackgroundPreviewVisible && wait.Elapsed < TimeSpan.FromSeconds(3))
            {
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                Thread.Sleep(5);
            }
            if (viewModel.IsBackgroundPreviewVisible || viewModel.CameraFrame is null)
                throw new InvalidOperationException("Sample did not return to camera.");
            viewModel.SelectCurtainCommand.ExecuteAsync(viewModel.Curtains[0]).GetAwaiter().GetResult();
            var start = viewModel.StartBackgroundCommand.ExecuteAsync(null);
            if (viewModel.IsBackgroundPreviewVisible) throw new InvalidOperationException("START retained sample overlay.");
            while (!start.IsCompleted)
            {
                Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                Thread.Sleep(5);
            }
            start.GetAwaiter().GetResult();
            Console.WriteLine("Verified all sample images, timed return to camera, and START clearing sample.");
        }
        if (verifyModeHold)
        {
            var area = window.GetVisualDescendants().OfType<Border>().Single(b => b.Name == "ModeHoldArea" && b.GetVisualAncestors().OfType<Control>().All(c => c.IsVisible));
            var point = area.TranslatePoint(new Point(area.Bounds.Width / 2, area.Bounds.Height / 2), window)!.Value;
            void Pump(int milliseconds)
            {
                var clock = System.Diagnostics.Stopwatch.StartNew();
                while (clock.ElapsedMilliseconds < milliseconds)
                {
                    Avalonia.Threading.Dispatcher.UIThread.RunJobs();
                    Thread.Sleep(5);
                }
            }
            window.MouseMove(point);
            window.MouseDown(point, Avalonia.Input.MouseButton.Left);
            Pump(200);
            window.MouseUp(point, Avalonia.Input.MouseButton.Left);
            Pump(3100);
            if (viewModel.Mode != ApplicationMode.User) throw new InvalidOperationException("Short tap opened mode chooser.");
            window.MouseDown(point, Avalonia.Input.MouseButton.Left);
            Pump(3200);
            window.MouseUp(point, Avalonia.Input.MouseButton.Left);
            if (viewModel.Mode != ApplicationMode.Startup) throw new InvalidOperationException("Three-second hold did not open chooser.");
            Console.WriteLine("Verified short-tap cancellation and three-second corner hold.");
        }
        window.Close();
        Console.WriteLine($"Rendered UI preview: {Path.GetFullPath(path)}");
    }
}

internal sealed class PreviewPaletteStore : CurtantControl.Services.ICurtainPaletteStore
{
    private CurtantControl.Services.CurtainPalette _value = LoadDefaults();
    private static CurtantControl.Services.CurtainPalette LoadDefaults()
    {
        var value = new CurtantControl.Services.CurtainPaletteStore().Load();
        value.RelayOrderFrontToBack = null;
        return value;
    }
    public CurtantControl.Services.CurtainPalette Load() => _value;
    public void Save(CurtantControl.Services.CurtainPalette palette) => _value = palette;
}
