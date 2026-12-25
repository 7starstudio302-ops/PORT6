using System.IO;
using System.Windows;

namespace Gta6PcLauncher;

public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        // Automated CI startup smoke test: verifies P/Invoke DLL loading and core engines, then exits 0
        if (e.Args.Length > 0 && e.Args[0] == "--self-test")
        {
            var logPath = Path.Combine(Path.GetTempPath(), "gta6pc-selftest.log");
            try
            {
                var version = NativeInterop.GetEngineVersion();
                var hw = NativeInterop.DetectHardware();
                var budget = NativeInterop.ComputeVramBudget(1, hw.dedicatedVramMB, false);
                var ultra = NativeInterop.ComputeVramBudget(1, hw.dedicatedVramMB, true);
                if (ultra.textureStreamingMB >= budget.textureStreamingMB)
                {
                    File.WriteAllText(logPath, "SELF-TEST FAILED: Ultra Low VRAM did not reduce texture pool.");
                    Shutdown(1);
                    return;
                }
                var shader = NativeInterop.CompileShader(
                    "cbuffer C : register(b0){}; float4 main() : SV_Target0 { return float4(1,1,1,1); }",
                    "DX12");
                if (shader.success != 1)
                {
                    File.WriteAllText(logPath, "SELF-TEST FAILED: Valid HLSL pixel shader failed validation.");
                    Shutdown(1);
                    return;
                }
                var vkFmt = NativeInterop.MapDxgiToVulkan("DXGI_FORMAT_BC7_UNORM_SRGB");
                if (vkFmt != "VK_FORMAT_BC7_SRGB_BLOCK")
                {
                    File.WriteAllText(logPath, "SELF-TEST FAILED: DXGI->Vulkan format map mismatch.");
                    Shutdown(1);
                    return;
                }
                var tempSave = Path.Combine(Path.GetTempPath(), "gta6pc_selftest_save.json");
                var checksum = NativeInterop.AtomicWriteVerified(tempSave, "{\"status\":\"ok\"}");
                if (File.Exists(tempSave)) File.Delete(tempSave);
                if (string.IsNullOrEmpty(checksum))
                {
                    File.WriteAllText(logPath, "SELF-TEST FAILED: Atomic verified write returned empty checksum.");
                    Shutdown(1);
                    return;
                }
                var msg = $"GTA6-PC SELF-TEST PASSED | {version} | GPU: {hw.gpuName} | DX12: {hw.dx12Status} | Vulkan: {hw.vulkanStatus} | Checksum: {checksum}";
                File.WriteAllText(logPath, msg);
                Console.WriteLine(msg);
                Shutdown(0);
            }
            catch (Exception ex)
            {
                File.WriteAllText(logPath, $"SELF-TEST EXCEPTION: {ex}");
                Console.Error.WriteLine($"SELF-TEST EXCEPTION: {ex}");
                Shutdown(1);
            }
            return;
        }

        var win = new MainWindow();
        MainWindow = win;
        win.Show();
    }
}
