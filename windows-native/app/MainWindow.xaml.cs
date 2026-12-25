using Microsoft.Win32;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;

namespace Gta6PcLauncher;

public partial class MainWindow : Window
{
    private NativeHardwareInfo _hw;

    public MainWindow()
    {
        InitializeComponent();
        try
        {
            EngineVersionText.Text = NativeInterop.GetEngineVersion();
            RefreshHardware();
            UpdateVramDisplay();
        }
        catch (DllNotFoundException ex)
        {
            MessageBox.Show(
                $"Required native library 'gta6pc_engine.dll' was not found next to GTA6-PC.exe.\n\nDetails: {ex.Message}",
                "GTA6-PC Startup Error",
                MessageBoxButton.OK,
                MessageBoxImage.Error);
            Application.Current.Shutdown(1);
        }
    }

    private void RefreshHardware()
    {
        _hw = NativeInterop.DetectHardware();
        HwCpuText.Text = $"CPU: {_hw.cpuModel} ({_hw.logicalThreads} logical threads)";
        HwGpuText.Text = $"GPU: {_hw.gpuName}";
        HwVramText.Text = $"Dedicated VRAM: {_hw.dedicatedVramMB} MB | Shared System GPU Memory: {_hw.sharedGpuMemMB} MB";
        HwRamText.Text = $"System RAM: {_hw.availableRamMB} MB available / {_hw.totalRamMB} MB total";
        HwApiText.Text = $"DirectX 12: {_hw.dx12Status} | Vulkan: {_hw.vulkanStatus}";
        HwIsaText.Text = $"Zen 2 ISA Flags — AVX2:{(_hw.hasAvx2 == 1 ? "Yes" : "No")}  FMA3:{(_hw.hasFma3 == 1 ? "Yes" : "No")}  BMI2:{(_hw.hasBmi2 == 1 ? "Yes" : "No")}  POPCNT:{(_hw.hasPopcnt == 1 ? "Yes" : "No")}  LZCNT:{(_hw.hasLzcnt == 1 ? "Yes" : "No")}";
    }

    private void ShowTab_Click(object sender, RoutedEventArgs e)
    {
        if (sender is not Button btn || btn.Tag is not string tag) return;
        PanelDashboard.Visibility = tag == "Dashboard" ? Visibility.Visible : Visibility.Collapsed;
        PanelVRAM.Visibility = tag == "VRAM" ? Visibility.Visible : Visibility.Collapsed;
        PanelAnalyzer.Visibility = tag == "Analyzer" ? Visibility.Visible : Visibility.Collapsed;
        PanelShader.Visibility = tag == "Shader" ? Visibility.Visible : Visibility.Collapsed;
        PanelAutosave.Visibility = tag == "Autosave" ? Visibility.Visible : Visibility.Collapsed;
        HeaderTitle.Text = tag switch
        {
            "VRAM" => "VRAM Manager",
            "Analyzer" => "Binary Format & Header Analyzer",
            "Shader" => "Shader Compiler & Validator",
            "Autosave" => "Autosave & Recovery",
            _ => "Hardware Detection & Overview"
        };
    }

    private void VramSettings_Changed(object sender, RoutedEventArgs e)
    {
        if (VramDetailsText != null) UpdateVramDisplay();
    }

    private void UpdateVramDisplay()
    {
        var idx = VramProfileCombo.SelectedIndex;
        var ultra = UltraLowVramCheck.IsChecked == true;
        var b = NativeInterop.ComputeVramBudget(idx, _hw.dedicatedVramMB, ultra);

        VramWarningText.Text = b.exceedsHardware == 1
            ? $"WARNING: Selected preset ({b.targetBudgetMB} MB) exceeds detected dedicated VRAM ({b.detectedVramMB} MB). Memory-budget presets do not add virtual VRAM."
            : (b.ultraLowVram == 1 ? "Ultra Low VRAM Consumption active: adaptive mip skip and aggressive eviction enabled." : string.Empty);

        VramDetailsText.Text =
            $"Target Pool: {b.targetBudgetMB} MB | Detected VRAM: {b.detectedVramMB} MB\n" +
            $"Texture Streaming: {b.textureStreamingMB} MB | Texture Cache: {b.textureCacheMB} MB\n" +
            $"Geometry Pool: {b.geometryStreamingMB} MB | Render Targets: {b.renderTargetsMB} MB\n" +
            $"Shadows: {b.shadowMapMB} MB | Reflections: {b.reflectionMB} MB | Shader Cache: {b.shaderCacheMB} MB\n" +
            $"Texture Cap: {b.textureResolutionCap} | Mip Bias: +{b.mipBias:0.0} | Render Scale: {b.renderScalePercent}%\n" +
            $"Unloading Policy: {b.unloadingPolicy} | Background Cap: {b.backgroundMemoryMB} MB";
    }

    private void OptimizeButton_Click(object sender, RoutedEventArgs e)
    {
        var ultra = _hw.dedicatedVramMB <= 4608;
        var b = NativeInterop.ComputeVramBudget(4, _hw.dedicatedVramMB, ultra);
        UltraLowVramCheck.IsChecked = ultra;
        VramProfileCombo.SelectedIndex = 4;

        var saveDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "GTA6-PC");
        Directory.CreateDirectory(saveDir);
        var profilePath = Path.Combine(saveDir, "profile.json");
        var json = JsonSerializer.Serialize(new
        {
            generatedAt = DateTime.UtcNow.ToString("O"),
            gpu = _hw.gpuName,
            dedicatedVramMB = _hw.dedicatedVramMB,
            ultraLowVram = ultra,
            textureStreamingMB = b.textureStreamingMB,
            renderScalePercent = b.renderScalePercent,
            targetFps = "25-30 FPS target (hardware permitting)"
        });
        var checksum = NativeInterop.AtomicWriteVerified(profilePath, json);
        OptimizeSummaryText.Text =
            $"Saved profile to {profilePath} (checksum {checksum}).\n" +
            $"Safe texture budget: {b.textureStreamingMB} MB | Render scale: {b.renderScalePercent}% | Ultra Low VRAM: {(ultra ? "Enabled" : "Disabled")}.\n" +
            $"Target pacing: 25–30 FPS where hardware permits (not guaranteed).";
        UpdateVramDisplay();
    }

    private void AnalyzeFile_Click(object sender, RoutedEventArgs e)
    {
        var dlg = new OpenFileDialog { Title = "Select legally accessible PE / DXBC / DXIL / SPIR-V file" };
        if (dlg.ShowDialog() != true) return;
        var rep = NativeInterop.AnalyzeBinaryFile(dlg.FileName);
        AnalyzerOutputText.Text =
            $"File: {dlg.FileName}\n" +
            $"Valid: {rep.valid == 1} | Format: {rep.format} | Arch: {rep.architecture}\n" +
            $"Machine: 0x{rep.machine:X4} | Subsystem: {rep.subsystem} | Sections: {rep.sectionCount}\n" +
            $"Shannon Entropy: {rep.entropyBitsPerByte:0.000} bits/byte\n" +
            $"Assessment: {rep.assessment}";
    }

    private void CompileShader_Click(object sender, RoutedEventArgs e)
    {
        var rep = NativeInterop.CompileShader(ShaderInputBox.Text, "DX12");
        ShaderOutputText.Text =
            $"Result: {(rep.success == 1 ? "PASS" : "FAIL")} | Stage: {rep.stage} | Hash: {rep.cacheHash}\n" +
            $"Resources: {rep.resourceCount} | IR Ops: {rep.irOpCount} | Errors: {rep.errorCount}\n" +
            $"{rep.message}";
    }

    private void SaveCheckpoint_Click(object sender, RoutedEventArgs e)
    {
        var saveDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "GTA6-PC", "Saves");
        Directory.CreateDirectory(saveDir);
        var path = Path.Combine(saveDir, $"checkpoint_{DateTime.UtcNow:yyyyMMdd_HHmmss}.json");
        var payload = JsonSerializer.Serialize(new
        {
            timestamp = DateTime.UtcNow.ToString("O"),
            profileIndex = VramProfileCombo.SelectedIndex,
            ultraLow = UltraLowVramCheck.IsChecked == true,
            gpu = _hw.gpuName
        });
        var checksum = NativeInterop.AtomicWriteVerified(path, payload);
        AutosaveStatusText.Text = string.IsNullOrEmpty(checksum)
            ? "FAILED to write atomic checkpoint."
            : $"Saved verified checkpoint:\n{path}\nChecksum: {checksum}";
    }
}
