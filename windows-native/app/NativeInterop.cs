using System.Runtime.InteropServices;
using System.Text;

namespace Gta6PcLauncher;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
public struct NativeVramBudget
{
    public ulong targetBudgetMB;
    public ulong detectedVramMB;
    public ulong textureStreamingMB;
    public ulong textureCacheMB;
    public ulong geometryStreamingMB;
    public ulong renderTargetsMB;
    public ulong shadowMapMB;
    public ulong reflectionMB;
    public ulong shaderCacheMB;
    public ulong osReserveMB;
    public ulong backgroundMemoryMB;
    public float mipBias;
    public int renderScalePercent;
    public int ultraLowVram;
    public int exceedsHardware;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 16)]
    public string textureResolutionCap;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 24)]
    public string unloadingPolicy;
}

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
public struct NativeHardwareInfo
{
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
    public string cpuModel;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
    public string gpuName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)]
    public string dx12Status;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)]
    public string vulkanStatus;
    public uint logicalThreads;
    public ulong totalRamMB;
    public ulong availableRamMB;
    public ulong dedicatedVramMB;
    public ulong sharedGpuMemMB;
    public int hasAvx2;
    public int hasFma3;
    public int hasBmi2;
    public int hasPopcnt;
    public int hasLzcnt;
    public int isWindows11OrNewer;
}

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
public struct NativeBinaryReport
{
    public int valid;
    public int isPe64;
    public ushort machine;
    public ushort subsystem;
    public ushort sectionCount;
    public double entropyBitsPerByte;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 48)]
    public string format;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 48)]
    public string architecture;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 160)]
    public string assessment;
}

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
public struct NativeShaderReport
{
    public int success;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 24)]
    public string stage;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 16)]
    public string cacheHash;
    public uint irOpCount;
    public uint resourceCount;
    public uint errorCount;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 192)]
    public string message;
}

public static class NativeInterop
{
    private const string DllName = "gta6pc_engine.dll";

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern void gta6pc_detect_hardware(out NativeHardwareInfo outInfo);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern void gta6pc_compute_vram_budget(
        int profileIndex, ulong detectedVramMB, int ultraLowVram, out NativeVramBudget outBudget);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl, CharSet = CharSet.Ansi)]
    private static extern void gta6pc_analyze_binary_file(string filePath, out NativeBinaryReport outReport);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl, CharSet = CharSet.Ansi)]
    private static extern void gta6pc_compile_shader_source(
        string source, string backend, out NativeShaderReport outReport);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl, CharSet = CharSet.Ansi)]
    private static extern int gta6pc_atomic_write_verified(
        string filePath, string jsonContent, StringBuilder outChecksum, int bufLen);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl, CharSet = CharSet.Ansi)]
    private static extern IntPtr gta6pc_map_dxgi_to_vulkan(string dxgiFormat);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern IntPtr gta6pc_get_version();

    public static NativeHardwareInfo DetectHardware()
    {
        gta6pc_detect_hardware(out var info);
        return info;
    }

    public static NativeVramBudget ComputeVramBudget(int profileIndex, ulong detectedVramMB, bool ultraLow)
    {
        gta6pc_compute_vram_budget(profileIndex, detectedVramMB, ultraLow ? 1 : 0, out var budget);
        return budget;
    }

    public static NativeBinaryReport AnalyzeBinaryFile(string path)
    {
        gta6pc_analyze_binary_file(path, out var rep);
        return rep;
    }

    public static NativeShaderReport CompileShader(string source, string backend)
    {
        gta6pc_compile_shader_source(source, backend, out var rep);
        return rep;
    }

    public static string AtomicWriteVerified(string filePath, string jsonContent)
    {
        var sb = new StringBuilder(64);
        var ok = gta6pc_atomic_write_verified(filePath, jsonContent, sb, sb.Capacity);
        return ok == 1 ? sb.ToString() : string.Empty;
    }

    public static string MapDxgiToVulkan(string dxgi) =>
        Marshal.PtrToStringAnsi(gta6pc_map_dxgi_to_vulkan(dxgi)) ?? "VK_FORMAT_UNDEFINED";

    public static string GetEngineVersion() =>
        Marshal.PtrToStringAnsi(gta6pc_get_version()) ?? "Unknown";
}
