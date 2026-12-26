using System;
using System.Collections.Generic;
using System.Linq;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace CurtantControl.ViewModels;

public sealed partial class OnScreenKeyboardViewModel : ViewModelBase
{
    private static readonly string[] DigitsRow = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
    private static readonly string[] AlphaRow1 = ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"];
    private static readonly string[] AlphaRow2 = ["a", "s", "d", "f", "g", "h", "j", "k", "l"];
    private static readonly string[] AlphaRow3 = ["z", "x", "c", "v", "b", "n", "m"];
    private static readonly string[] SymbolRow1 = ["!", "@", "#", "$", "%", "^", "&", "*", "(", ")"];
    private static readonly string[] SymbolRow2 = ["-", "_", "=", "+", "[", "]", "{", "}", "\\", "|"];
    private static readonly string[] SymbolRow3 = [";", ":", "'", "\"", ",", ".", "<", ">", "/", "?", "~", "`"];

    private Action<string>? _onSubmit;
    private Action<string>? _onChanged;

    [ObservableProperty] public partial bool IsOpen { get; set; }
    [ObservableProperty] public partial string TargetLabel { get; set; } = "Input";
    [ObservableProperty] public partial string Text { get; set; } = "";
    [ObservableProperty] public partial bool IsPassword { get; set; }
    [ObservableProperty] public partial bool RevealPassword { get; set; }
    [ObservableProperty] public partial bool IsShift { get; set; }
    [ObservableProperty] public partial bool IsCapsLock { get; set; }
    [ObservableProperty] public partial bool IsSymbols { get; set; }
    [ObservableProperty] public partial string SubmitLabel { get; set; } = "Done";

    public bool UseUpperCase => IsShift || IsCapsLock;
    public string ShiftLabel => IsCapsLock ? "CAPS" : IsShift ? "SHIFT" : "Shift";
    public string SymbolsToggleLabel => IsSymbols ? "ABC" : "?123";
    public string RevealLabel => RevealPassword ? "Hide" : "Show";

    public string DisplayText => IsPassword && !RevealPassword
        ? (Text.Length == 0 ? "" : new string('●', Text.Length))
        : Text;

    public IReadOnlyList<string> Row1 => IsSymbols ? SymbolRow1 : DigitsRow;
    public IReadOnlyList<string> Row2 => IsSymbols ? SymbolRow2
        : UseUpperCase ? AlphaRow1.Select(c => c.ToUpperInvariant()).ToArray() : AlphaRow1;
    public IReadOnlyList<string> Row3 => IsSymbols ? SymbolRow3
        : UseUpperCase ? AlphaRow2.Select(c => c.ToUpperInvariant()).ToArray() : AlphaRow2;
    public IReadOnlyList<string> Row4 => IsSymbols ? Array.Empty<string>()
        : UseUpperCase ? AlphaRow3.Select(c => c.ToUpperInvariant()).ToArray() : AlphaRow3;

    public bool ShowAlphaRow => !IsSymbols;

    partial void OnTextChanged(string value)
    {
        OnPropertyChanged(nameof(DisplayText));
        _onChanged?.Invoke(value);
    }

    partial void OnIsPasswordChanged(bool value) => OnPropertyChanged(nameof(DisplayText));

    partial void OnRevealPasswordChanged(bool value)
    {
        OnPropertyChanged(nameof(DisplayText));
        OnPropertyChanged(nameof(RevealLabel));
    }

    partial void OnIsShiftChanged(bool value) => NotifyLayout();
    partial void OnIsCapsLockChanged(bool value) => NotifyLayout();
    partial void OnIsSymbolsChanged(bool value) => NotifyLayout();

    private void NotifyLayout()
    {
        OnPropertyChanged(nameof(UseUpperCase));
        OnPropertyChanged(nameof(ShiftLabel));
        OnPropertyChanged(nameof(SymbolsToggleLabel));
        OnPropertyChanged(nameof(Row1));
        OnPropertyChanged(nameof(Row2));
        OnPropertyChanged(nameof(Row3));
        OnPropertyChanged(nameof(Row4));
        OnPropertyChanged(nameof(ShowAlphaRow));
    }

    public void Open(
        string targetLabel,
        string initialText,
        bool isPassword,
        Action<string>? onSubmit,
        Action<string>? onChanged = null,
        string submitLabel = "Done")
    {
        TargetLabel = string.IsNullOrWhiteSpace(targetLabel) ? "Input" : targetLabel;
        IsPassword = isPassword;
        RevealPassword = !isPassword;
        IsShift = false;
        IsCapsLock = false;
        IsSymbols = false;
        SubmitLabel = string.IsNullOrWhiteSpace(submitLabel) ? "Done" : submitLabel;
        _onChanged = null;
        Text = initialText ?? "";
        _onChanged = onChanged;
        _onSubmit = onSubmit;
        IsOpen = true;
    }

    [RelayCommand]
    private void TypeKey(string? value)
    {
        if (!IsOpen || string.IsNullOrEmpty(value)) return;
        Text += value;
        if (IsShift && !IsCapsLock) IsShift = false;
    }

    [RelayCommand]
    private void Space()
    {
        if (!IsOpen) return;
        Text += " ";
    }

    [RelayCommand]
    private void Backspace()
    {
        if (!IsOpen || Text.Length == 0) return;
        Text = Text[..^1];
    }

    [RelayCommand]
    private void Clear()
    {
        if (!IsOpen) return;
        Text = "";
    }

    [RelayCommand]
    private void ToggleShift()
    {
        if (!IsOpen) return;
        if (IsSymbols)
        {
            IsSymbols = false;
            IsShift = true;
            return;
        }

        if (!IsShift && !IsCapsLock)
        {
            IsShift = true;
        }
        else if (IsShift && !IsCapsLock)
        {
            IsShift = false;
            IsCapsLock = true;
        }
        else
        {
            IsShift = false;
            IsCapsLock = false;
        }
    }

    [RelayCommand]
    private void ToggleSymbols()
    {
        if (!IsOpen) return;
        IsSymbols = !IsSymbols;
    }

    [RelayCommand]
    private void ToggleReveal()
    {
        if (!IsOpen || !IsPassword) return;
        RevealPassword = !RevealPassword;
    }

    [RelayCommand]
    private void Submit()
    {
        if (!IsOpen) return;
        var callback = _onSubmit;
        var result = Text;
        Close();
        callback?.Invoke(result);
    }

    [RelayCommand]
    private void Close()
    {
        IsOpen = false;
        _onSubmit = null;
        _onChanged = null;
    }
}
