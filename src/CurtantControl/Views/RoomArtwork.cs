using System;
using System.IO;
using Avalonia;
using Avalonia.Controls;
using Avalonia.Media.Imaging;
using Avalonia.Platform;
using CurtantControl.Services;

namespace CurtantControl.Views;

public sealed class RoomArtwork : Image
{
    public static readonly StyledProperty<string?> ImagePathProperty =
        AvaloniaProperty.Register<RoomArtwork, string?>(nameof(ImagePath));

    private Bitmap? _bitmap;

    public string? ImagePath
    {
        get => GetValue(ImagePathProperty);
        set => SetValue(ImagePathProperty, value);
    }

    protected override void OnAttachedToVisualTree(VisualTreeAttachmentEventArgs e)
    {
        base.OnAttachedToVisualTree(e);
        LoadArtwork();
    }

    protected override void OnDetachedFromVisualTree(VisualTreeAttachmentEventArgs e)
    {
        ClearArtwork();
        base.OnDetachedFromVisualTree(e);
    }

    protected override void OnPropertyChanged(AvaloniaPropertyChangedEventArgs change)
    {
        base.OnPropertyChanged(change);
        if (change.Property == ImagePathProperty && VisualRoot is not null) LoadArtwork();
    }

    private void LoadArtwork()
    {
        ClearArtwork();
        if (ImagePath is not { Length: > 0 } path) return;
        try
        {
            if (path.StartsWith("avares://CurtantControl/Assets/RazrII/", StringComparison.Ordinal))
            {
                using var stream = AssetLoader.Open(new Uri(path));
                _bitmap = new Bitmap(stream);
            }
            else _bitmap = BackgroundPreviewLoader.Load(path);
            Source = _bitmap;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException
            or InvalidOperationException or NotSupportedException)
        {
            // A missing or unreadable image leaves the room label and background color visible.
        }
    }

    private void ClearArtwork()
    {
        Source = null;
        _bitmap?.Dispose();
        _bitmap = null;
    }
}
