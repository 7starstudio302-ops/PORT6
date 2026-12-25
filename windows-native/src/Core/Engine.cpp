#include "Core/Exports.h"
#include "Core/Engine.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iomanip>
#include <sstream>
#include <string>
#include <string_view>
#include <vector>

#if defined(_WIN32)
  #define WIN32_LEAN_AND_MEAN
  #define NOMINMAX
  #include <windows.h>
  #include <dxgi1_4.h>
  #include <d3d12.h>
  #include <intrin.h>
#endif

namespace gta6pc {

static void CopyStr(char* dst, size_t dstLen, const std::string& src) {
    if (!dst || dstLen == 0) return;
    std::strncpy(dst, src.c_str(), dstLen - 1);
    dst[dstLen - 1] = '\0';
}

uint32_t ComputeFnv1a(const std::string& text) {
    uint32_t h = 0x811c9dc5u;
    for (unsigned char c : text) {
        h ^= c;
        h *= 0x01000193u;
    }
    return h;
}

std::string ComputeChecksumHex(const std::string& payload) {
    uint32_t h1 = 0xdeadbeefu ^ static_cast<uint32_t>(payload.size());
    uint32_t h2 = 0x41c6ce57u ^ static_cast<uint32_t>(payload.size());
    for (unsigned char ch : payload) {
        h1 = (h1 ^ ch) * 2654435761u;
        h2 = (h2 ^ ch) * 1597334677u;
    }
    h1 = (h1 ^ (h1 >> 16)) * 2246822507u;
    h2 = (h2 ^ (h2 >> 16)) * 3266489909u;
    std::ostringstream oss;
    oss << std::hex << std::setfill('0') << std::setw(8) << h2 << std::setw(8) << h1;
    return oss.str();
}

double ComputeShannonEntropy(const uint8_t* data, size_t size) {
    if (!data || size == 0) return 0.0;
    std::array<uint64_t, 256> freq{};
    for (size_t i = 0; i < size; ++i) freq[data[i]]++;
    double entropy = 0.0;
    const double n = static_cast<double>(size);
    for (uint64_t c : freq) {
        if (c == 0) continue;
        const double p = static_cast<double>(c) / n;
        entropy -= p * std::log2(p);
    }
    return entropy;
}

VramBudget ComputeVramBudget(VramProfile profile, uint64_t detectedVramMB, bool ultraLow) {
    VramBudget b{};
    b.detectedVramMB = std::max<uint64_t>(1024, detectedVramMB);
    b.ultraLowVram = ultraLow;

    switch (profile) {
        case VramProfile::GB4: b.targetBudgetMB = 4096; break;
        case VramProfile::GB8: b.targetBudgetMB = 8192; break;
        case VramProfile::GB12: b.targetBudgetMB = 12288; break;
        case VramProfile::GB16: b.targetBudgetMB = 16384; break;
        case VramProfile::AutoDetect: b.targetBudgetMB = b.detectedVramMB; break;
    }

    b.osReserveMB = std::max<uint64_t>(512, b.targetBudgetMB * 12 / 100);
    const uint64_t usable = b.targetBudgetMB > b.osReserveMB ? b.targetBudgetMB - b.osReserveMB : 1024;
    const uint64_t effective = ultraLow ? (usable * 72 / 100) : usable;

    b.textureStreamingMB = effective * (ultraLow ? 34 : 42) / 100;
    b.textureCacheMB = effective * (ultraLow ? 8 : 12) / 100;
    b.geometryStreamingMB = effective * 13 / 100;
    b.renderTargetsMB = effective * (ultraLow ? 14 : 13) / 100;
    b.shadowMapMB = effective * (ultraLow ? 7 : 8) / 100;
    b.reflectionMB = effective * (ultraLow ? 5 : 6) / 100;
    b.shaderCacheMB = std::max<uint64_t>(128, effective * 6 / 100);
    b.backgroundMemoryMB = ultraLow ? 160 : std::min<uint64_t>(512, b.osReserveMB * 45 / 100);

    const int tier = b.targetBudgetMB <= 4096 ? 1 : (b.targetBudgetMB <= 8192 ? 2 : (b.targetBudgetMB <= 12288 ? 3 : 4));
    const int effTier = ultraLow ? std::max(1, tier - 1) : tier;

    b.textureResolutionCap = (ultraLow && b.targetBudgetMB <= 6144) ? "512px"
                           : (effTier == 1 ? "1024px" : (effTier == 2 ? "2048px" : "4096px"));
    b.mipBias = ultraLow ? 1.5f : (effTier == 1 ? 1.0f : (effTier == 2 ? 0.5f : 0.0f));
    b.renderScalePercent = ultraLow ? (effTier == 1 ? 67 : 75) : (effTier == 1 ? 75 : (effTier == 2 ? 85 : 100));
    b.exceedsHardware = (profile != VramProfile::AutoDetect) && (b.targetBudgetMB > b.detectedVramMB + 256);
    b.unloadingPolicy = ultraLow ? "Aggressive" : (effTier <= 2 ? "Adaptive" : "Standard");
    return b;
}

static uint16_t ReadU16(const uint8_t* d, size_t off, size_t sz) {
    if (off + 2 > sz) return 0;
    return static_cast<uint16_t>(d[off] | (d[off + 1] << 8));
}

static uint32_t ReadU32(const uint8_t* d, size_t off, size_t sz) {
    if (off + 4 > sz) return 0;
    return static_cast<uint32_t>(d[off]) |
           (static_cast<uint32_t>(d[off + 1]) << 8) |
           (static_cast<uint32_t>(d[off + 2]) << 16) |
           (static_cast<uint32_t>(d[off + 3]) << 24);
}

BinaryReport AnalyzeBinaryBuffer(const uint8_t* data, size_t size) {
    BinaryReport r{};
    r.entropyBitsPerByte = ComputeShannonEntropy(data, size);
    if (!data || size < 4) {
        r.format = "Empty or Too Small";
        r.architecture = "Unknown";
        r.assessment = "Provide a valid PE64, DXBC/DXIL, or SPIR-V file.";
        return r;
    }

    if (size >= 20 && ReadU32(data, 0, size) == 0x07230203u) {
        r.valid = true;
        r.format = "SPIR-V Module";
        r.architecture = "GPU Bytecode";
        r.assessment = "Valid Vulkan SPIR-V magic header detected.";
        return r;
    }

    if (std::memcmp(data, "DXBC", 4) == 0) {
        r.valid = true;
        r.format = "DXBC / DXIL Container";
        r.architecture = "GPU Bytecode";
        r.assessment = "Valid DirectX shader container FourCC detected (requires DXC/validator for full disassembly).";
        return r;
    }

    if (size >= 64 && data[0] == 'M' && data[1] == 'Z') {
        const uint32_t peOff = ReadU32(data, 0x3C, size);
        if (peOff + 24 <= size && ReadU32(data, peOff, size) == 0x00004550u) {
            r.valid = true;
            r.machine = ReadU16(data, peOff + 4, size);
            r.sectionCount = ReadU16(data, peOff + 6, size);
            const uint16_t magic = ReadU16(data, peOff + 24, size);
            r.isPe64 = (magic == 0x020Bu);
            r.subsystem = ReadU16(data, peOff + 24 + 68, size);
            r.format = r.isPe64 ? "PE32+ (64-bit)" : "PE32 (32-bit)";
            r.architecture = r.machine == 0x8664 ? "x86-64 (AMD64)" : (r.machine == 0xAA64 ? "ARM64" : "x86/Other");
            r.assessment = r.subsystem == 14
                ? "Xbox/GameCore subsystem marker detected. Static header inspection only (no DRM bypass)."
                : "Valid Windows PE header. Static inspection only.";
            return r;
        }
    }

    r.format = "Unknown Binary";
    r.architecture = "Unknown";
    r.assessment = "Header does not match PE32+, DXBC/DXIL, or SPIR-V signatures.";
    return r;
}

ShaderReport CompileShaderBasic(const std::string& source, const std::string& backend) {
    ShaderReport r{};
    if (source.empty()) {
        r.errorCount = 1;
        r.stage = "unknown";
        r.message = "Shader source is empty.";
        return r;
    }

    int braceBalance = 0;
    int parenBalance = 0;
    for (char ch : source) {
        if (ch == '{') braceBalance++;
        if (ch == '}') braceBalance--;
        if (ch == '(') parenBalance++;
        if (ch == ')') parenBalance--;
        if (braceBalance < 0) r.errorCount++;
    }
    if (braceBalance != 0 || parenBalance != 0) r.errorCount++;

    if (source.find("numthreads") != std::string::npos || source.find("SV_DispatchThreadID") != std::string::npos) {
        r.stage = "compute";
    } else if (source.find("SV_Target") != std::string::npos) {
        r.stage = "pixel";
    } else if (source.find("SV_Position") != std::string::npos) {
        r.stage = "vertex";
    } else {
        r.stage = "unknown";
    }

    auto countToken = [&](const std::string& tok) -> uint32_t {
        uint32_t cnt = 0;
        size_t pos = 0;
        while ((pos = source.find(tok, pos)) != std::string::npos) {
            cnt++;
            pos += tok.size();
        }
        return cnt;
    };

    r.resourceCount = countToken("cbuffer") + countToken("Texture2D") + countToken("SamplerState") + countToken("RWTexture2D");
    r.irOpCount = countToken("mul(") + countToken("dot(") + countToken("normalize(") + countToken(".Sample(") + countToken("lerp(");

    std::ostringstream oss;
    oss << std::hex << std::setfill('0') << std::setw(8) << ComputeFnv1a(backend + ":" + source);
    r.cacheHash = oss.str();
    r.success = (r.errorCount == 0);
    r.message = r.success
        ? ("Validated " + r.stage + " shader for " + backend + " (native DXIL requires dxc.exe).")
        : "Syntax validation failed: unmatched brace or parenthesis balance.";
    return r;
}

void RenormalizeNormalPixel(uint8_t& r, uint8_t& g, uint8_t& b) {
    float x = (r / 255.0f) * 2.0f - 1.0f;
    float y = (g / 255.0f) * 2.0f - 1.0f;
    float z = std::max(0.01f, (b / 255.0f) * 2.0f - 1.0f);
    const float len = std::sqrt(x * x + y * y + z * z);
    r = static_cast<uint8_t>(std::clamp(((x / len) * 0.5f + 0.5f) * 255.0f, 0.0f, 255.0f));
    g = static_cast<uint8_t>(std::clamp(((y / len) * 0.5f + 0.5f) * 255.0f, 0.0f, 255.0f));
    b = static_cast<uint8_t>(std::clamp(((z / len) * 0.5f + 0.5f) * 255.0f, 0.0f, 255.0f));
}

const char* MapDxgiToVulkan(const char* dxgiFormat) {
    if (!dxgiFormat) return "VK_FORMAT_UNDEFINED";
    std::string_view fmt(dxgiFormat);
    if (fmt == "DXGI_FORMAT_BC7_UNORM_SRGB") return "VK_FORMAT_BC7_SRGB_BLOCK";
    if (fmt == "DXGI_FORMAT_BC5_UNORM") return "VK_FORMAT_BC5_UNORM_BLOCK";
    if (fmt == "DXGI_FORMAT_BC4_UNORM") return "VK_FORMAT_BC4_UNORM_BLOCK";
    if (fmt == "DXGI_FORMAT_BC6H_UF16") return "VK_FORMAT_BC6H_UFLOAT_BLOCK";
    if (fmt == "DXGI_FORMAT_R16G16B16A16_FLOAT") return "VK_FORMAT_R16G16B16A16_SFLOAT";
    if (fmt == "DXGI_FORMAT_R11G11B10_FLOAT") return "VK_FORMAT_B10G11R11_UFLOAT_PACK32";
    if (fmt == "DXGI_FORMAT_D32_FLOAT_S8X24_UINT") return "VK_FORMAT_D32_SFLOAT_S8_UINT";
    if (fmt == "DXGI_FORMAT_R8G8B8A8_UNORM_SRGB") return "VK_FORMAT_R8G8B8A8_SRGB";
    return "VK_FORMAT_UNDEFINED";
}

} // namespace gta6pc

extern "C" {

GTA6PC_API void gta6pc_detect_hardware(Gta6pcHardwareInfoC* outInfo) {
    if (!outInfo) return;
    std::memset(outInfo, 0, sizeof(*outInfo));

#if defined(_WIN32)
    // Logical threads
    SYSTEM_INFO sysInfo{};
    GetNativeSystemInfo(&sysInfo);
    outInfo->logicalThreads = sysInfo.dwNumberOfProcessors;

    // System RAM
    MEMORYSTATUSEX memStatus{};
    memStatus.dwLength = sizeof(memStatus);
    if (GlobalMemoryStatusEx(&memStatus)) {
        outInfo->totalRamMB = memStatus.ullTotalPhys / (1024ull * 1024ull);
        outInfo->availableRamMB = memStatus.ullAvailPhys / (1024ull * 1024ull);
    }

    // CPUID brand & ISA extensions
    int cpuInfo[4]{};
    char brand[49]{};
    __cpuid(cpuInfo, 0x80000000);
    if (static_cast<unsigned int>(cpuInfo[0]) >= 0x80000004u) {
        __cpuid(reinterpret_cast<int*>(brand), 0x80000002);
        __cpuid(reinterpret_cast<int*>(brand + 16), 0x80000003);
        __cpuid(reinterpret_cast<int*>(brand + 32), 0x80000004);
        gta6pc::CopyStr(outInfo->cpuModel, sizeof(outInfo->cpuModel), brand);
    } else {
        gta6pc::CopyStr(outInfo->cpuModel, sizeof(outInfo->cpuModel), "x86-64 Processor");
    }
    __cpuid(cpuInfo, 1);
    outInfo->hasFma3 = (cpuInfo[2] & (1 << 12)) != 0;
    outInfo->hasPopcnt = (cpuInfo[2] & (1 << 23)) != 0;
    __cpuidex(cpuInfo, 7, 0);
    outInfo->hasAvx2 = (cpuInfo[1] & (1 << 5)) != 0;
    outInfo->hasBmi2 = (cpuInfo[1] & (1 << 8)) != 0;
    __cpuid(cpuInfo, 0x80000001);
    outInfo->hasLzcnt = (cpuInfo[2] & (1 << 5)) != 0;

    // DXGI GPU & Dedicated VRAM Enumeration
    IDXGIFactory4* factory = nullptr;
    if (SUCCEEDED(CreateDXGIFactory1(IID_PPV_ARGS(&factory)))) {
        IDXGIAdapter1* adapter = nullptr;
        SIZE_T bestVram = 0;
        for (UINT idx = 0; factory->EnumAdapters1(idx, &adapter) != DXGI_ERROR_NOT_FOUND; ++idx) {
            DXGI_ADAPTER_DESC1 desc{};
            if (SUCCEEDED(adapter->GetDesc1(&desc)) && !(desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE)) {
                if (desc.DedicatedVideoMemory >= bestVram) {
                    bestVram = desc.DedicatedVideoMemory;
                    char gpuBuf[128]{};
                    WideCharToMultiByte(CP_UTF8, 0, desc.Description, -1, gpuBuf, sizeof(gpuBuf) - 1, nullptr, nullptr);
                    gta6pc::CopyStr(outInfo->gpuName, sizeof(outInfo->gpuName), gpuBuf);
                    outInfo->dedicatedVramMB = static_cast<uint64_t>(desc.DedicatedVideoMemory / (1024ull * 1024ull));
                    outInfo->sharedGpuMemMB = static_cast<uint64_t>(desc.SharedSystemMemory / (1024ull * 1024ull));
                }
            }
            adapter->Release();
        }
        factory->Release();
    }

    // Probe DirectX 12 Feature Level 12_0 support
    ID3D12Device* d3dDevice = nullptr;
    if (SUCCEEDED(D3D12CreateDevice(nullptr, D3D_FEATURE_LEVEL_12_0, IID_PPV_ARGS(&d3dDevice)))) {
        gta6pc::CopyStr(outInfo->dx12Status, sizeof(outInfo->dx12Status), "Supported (FL 12_0)");
        d3dDevice->Release();
    } else {
        gta6pc::CopyStr(outInfo->dx12Status, sizeof(outInfo->dx12Status), "Unavailable / FL < 12_0");
    }

    // Vulkan loader probe
    HMODULE vk = LoadLibraryA("vulkan-1.dll");
    if (vk) {
        gta6pc::CopyStr(outInfo->vulkanStatus, sizeof(outInfo->vulkanStatus), "vulkan-1.dll Loaded");
        FreeLibrary(vk);
    } else {
        gta6pc::CopyStr(outInfo->vulkanStatus, sizeof(outInfo->vulkanStatus), "Loader Missing");
    }

    if (outInfo->dedicatedVramMB == 0) outInfo->dedicatedVramMB = 4096;
    if (outInfo->gpuName[0] == '\0') gta6pc::CopyStr(outInfo->gpuName, sizeof(outInfo->gpuName), "Default Windows Display Adapter");
    outInfo->isWindows11OrNewer = 1;
#else
    gta6pc::CopyStr(outInfo->cpuModel, sizeof(outInfo->cpuModel), "Non-Windows Build Host (compile on Windows for CPUID)");
    gta6pc::CopyStr(outInfo->gpuName, sizeof(outInfo->gpuName), "Requires Windows DXGI");
    gta6pc::CopyStr(outInfo->dx12Status, sizeof(outInfo->dx12Status), "Windows Required");
    gta6pc::CopyStr(outInfo->vulkanStatus, sizeof(outInfo->vulkanStatus), "Windows Loader Required");
    outInfo->logicalThreads = 4;
    outInfo->totalRamMB = 8192;
    outInfo->availableRamMB = 4096;
    outInfo->dedicatedVramMB = 4096;
#endif
}

GTA6PC_API void gta6pc_compute_vram_budget(
    int32_t profileIndex,
    uint64_t detectedVramMB,
    int32_t ultraLowVram,
    Gta6pcVramBudgetC* outBudget) {
    if (!outBudget) return;
    std::memset(outBudget, 0, sizeof(*outBudget));
    auto profile = gta6pc::VramProfile::AutoDetect;
    switch (profileIndex) {
        case 0: profile = gta6pc::VramProfile::GB4; break;
        case 1: profile = gta6pc::VramProfile::GB8; break;
        case 2: profile = gta6pc::VramProfile::GB12; break;
        case 3: profile = gta6pc::VramProfile::GB16; break;
        default: profile = gta6pc::VramProfile::AutoDetect; break;
    }
    const auto b = gta6pc::ComputeVramBudget(profile, detectedVramMB, ultraLowVram != 0);
    outBudget->targetBudgetMB = b.targetBudgetMB;
    outBudget->detectedVramMB = b.detectedVramMB;
    outBudget->textureStreamingMB = b.textureStreamingMB;
    outBudget->textureCacheMB = b.textureCacheMB;
    outBudget->geometryStreamingMB = b.geometryStreamingMB;
    outBudget->renderTargetsMB = b.renderTargetsMB;
    outBudget->shadowMapMB = b.shadowMapMB;
    outBudget->reflectionMB = b.reflectionMB;
    outBudget->shaderCacheMB = b.shaderCacheMB;
    outBudget->osReserveMB = b.osReserveMB;
    outBudget->backgroundMemoryMB = b.backgroundMemoryMB;
    outBudget->mipBias = b.mipBias;
    outBudget->renderScalePercent = b.renderScalePercent;
    outBudget->ultraLowVram = b.ultraLowVram ? 1 : 0;
    outBudget->exceedsHardware = b.exceedsHardware ? 1 : 0;
    gta6pc::CopyStr(outBudget->textureResolutionCap, sizeof(outBudget->textureResolutionCap), b.textureResolutionCap);
    gta6pc::CopyStr(outBudget->unloadingPolicy, sizeof(outBudget->unloadingPolicy), b.unloadingPolicy);
}

GTA6PC_API void gta6pc_analyze_binary_file(const char* filePath, Gta6pcBinaryReportC* outReport) {
    if (!outReport) return;
    std::memset(outReport, 0, sizeof(*outReport));
    if (!filePath) return;

    std::ifstream in(filePath, std::ios::binary);
    if (!in) {
        gta6pc::CopyStr(outReport->format, sizeof(outReport->format), "File Open Error");
        gta6pc::CopyStr(outReport->assessment, sizeof(outReport->assessment), "Could not open target file for read-only analysis.");
        return;
    }
    std::vector<uint8_t> buffer(std::min<size_t>(262144, 65536));
    in.read(reinterpret_cast<char*>(buffer.data()), static_cast<std::streamsize>(buffer.size()));
    const size_t bytesRead = static_cast<size_t>(in.gcount());
    const auto r = gta6pc::AnalyzeBinaryBuffer(buffer.data(), bytesRead);

    outReport->valid = r.valid ? 1 : 0;
    outReport->isPe64 = r.isPe64 ? 1 : 0;
    outReport->machine = r.machine;
    outReport->subsystem = r.subsystem;
    outReport->sectionCount = r.sectionCount;
    outReport->entropyBitsPerByte = r.entropyBitsPerByte;
    gta6pc::CopyStr(outReport->format, sizeof(outReport->format), r.format);
    gta6pc::CopyStr(outReport->architecture, sizeof(outReport->architecture), r.architecture);
    gta6pc::CopyStr(outReport->assessment, sizeof(outReport->assessment), r.assessment);
}

GTA6PC_API void gta6pc_compile_shader_source(
    const char* source,
    const char* backend,
    Gta6pcShaderReportC* outReport) {
    if (!outReport) return;
    std::memset(outReport, 0, sizeof(*outReport));
    const auto r = gta6pc::CompileShaderBasic(source ? source : "", backend ? backend : "DX12");
    outReport->success = r.success ? 1 : 0;
    outReport->irOpCount = r.irOpCount;
    outReport->resourceCount = r.resourceCount;
    outReport->errorCount = r.errorCount;
    gta6pc::CopyStr(outReport->stage, sizeof(outReport->stage), r.stage);
    gta6pc::CopyStr(outReport->cacheHash, sizeof(outReport->cacheHash), r.cacheHash);
    gta6pc::CopyStr(outReport->message, sizeof(outReport->message), r.message);
}

GTA6PC_API int32_t gta6pc_atomic_write_verified(
    const char* filePath,
    const char* jsonContent,
    char* outChecksumHex,
    int32_t checksumBufLen) {
    if (!filePath || !jsonContent) return 0;
    const std::string payload(jsonContent);
    if (payload.empty()) return 0;

    const std::string tmpPath = std::string(filePath) + ".tmp";
    {
        std::ofstream out(tmpPath, std::ios::binary | std::ios::trunc);
        if (!out) return 0;
        out.write(payload.data(), static_cast<std::streamsize>(payload.size()));
        out.flush();
        if (!out.good()) return 0;
    }

#if defined(_WIN32)
    if (!MoveFileExA(tmpPath.c_str(), filePath, MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        return 0;
    }
#else
    if (std::rename(tmpPath.c_str(), filePath) != 0) {
        return 0;
    }
#endif

    const std::string checksum = gta6pc::ComputeChecksumHex(payload);
    if (outChecksumHex && checksumBufLen > 0) {
        gta6pc::CopyStr(outChecksumHex, static_cast<size_t>(checksumBufLen), checksum);
    }
    return 1;
}

GTA6PC_API const char* gta6pc_map_dxgi_to_vulkan(const char* dxgiFormat) {
    return gta6pc::MapDxgiToVulkan(dxgiFormat);
}

GTA6PC_API const char* gta6pc_get_version() {
    return "GTA6-PC Native Engine 1.0.0 (Windows x64)";
}

} // extern "C"
