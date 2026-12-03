using System;
using Avalonia;
using Avalonia.Controls;
using Avalonia.Input;

namespace CurtantControl.Views;

public sealed class SwitchRazrButton : Button
{
    private IPointer? _pressedPointer;
    private bool _suppressClick;

    protected override Type StyleKeyOverride => typeof(Button);

    protected override void OnPointerPressed(PointerPressedEventArgs e)
    {
        if (_pressedPointer is not null && IsPressed)
            return;

        if (!e.GetCurrentPoint(this).Properties.IsLeftButtonPressed || !ContainsPoint(e.GetPosition(this)))
            return;

        _pressedPointer = e.Pointer;
        base.OnPointerPressed(e);
    }

    protected override void OnPointerReleased(PointerReleasedEventArgs e)
    {
        if (_pressedPointer != e.Pointer || e.InitialPressMouseButton != MouseButton.Left)
            return;

        _pressedPointer = null;
        // Let Button clear its pressed state even when the gesture must not click.
        _suppressClick = !IsEffectivelyVisible || !ContainsPoint(e.GetPosition(this));
        try
        {
            base.OnPointerReleased(e);
        }
        finally
        {
            _suppressClick = false;
        }
    }

    protected override void OnPointerCaptureLost(PointerCaptureLostEventArgs e)
    {
        if (_pressedPointer != e.Pointer)
            return;

        _pressedPointer = null;
        base.OnPointerCaptureLost(e);
    }

    protected override void OnClick()
    {
        if (!_suppressClick)
            base.OnClick();
    }

    private bool ContainsPoint(Point point) =>
        new RoundedRect(new Rect(Bounds.Size), CornerRadius).ContainsExclusive(point);
}
