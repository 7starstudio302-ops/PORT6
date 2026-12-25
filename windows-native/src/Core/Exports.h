#pragma once
#include <cstdint>

#if defined(_WIN32)
  #if defined(GTA6PC_ENGINE_EXPORTS)
    #define GTA6PC_API __declspec(dllexport)
  #else
    #define GTA6PC_API __declspec(dllimport)
  #endif
#else
  #define GTA6PC_API
#endif

extern "C" {

// VramProfile: 0=4GB, 1=8GB, 2=12GB, 3=16GB, 4=AutoDetect
struct Gta6pcVramBudgetC {
    uint64_t targetBudgetMB;
    uint64_t detectedVramMB;
    uint64_t textureStreamingMB;
    uint64_t textureCacheMB;
    uint64_t geometryStreamingMB;
    uint64_t renderTargetsMB;
    uint64_t shadowMapMB;
    uint64_t reflectionMB;
    uint64_t shaderCacheMB;
    uint64_t osReserveMB;
    uint64_t backgroundMemoryMB;
    float mipBias;
    int32_t renderScalePercent;
    int32_t ultraLowVram;
    int32_t exceedsHardware;
    char textureResolutionCap[16];
    char unloadingPolicy[24];
};

struct Gta6pcHardwareInfoC {
    char cpuModel[128];
    char gpuName[128];
    char dx12Status[64];
    char vulkanStatus[64];
    uint32_t logicalThreads;
    uint64_t totalRamMB;
    uint64_t availableRamMB;
    uint64_t dedicatedVramMB;
    uint64_t sharedGpuMemMB;
    int32_t hasAvx2;
    int32_t hasFma3;
    int32_t hasBmi2;
    int32_t hasPopcnt;
    int32_t hasLzcnt;
    int32_t isWindows11OrNewer;
};

struct Gta6pcBinaryReportC {
    int32_t valid;
    int32_t isPe64;
    uint16_t machine;
    uint16_t subsystem;
    uint16_t sectionCount;
    double entropyBitsPerByte;
    char format[48];
    char architecture[48];
    char assessment[160];
};

struct Gta6pcShaderReportC {
    int32_t success;
    char stage[24];
    char cacheHash[16];
    uint32_t irOpCount;
    uint32_t resourceCount;
    uint32_t errorCount;
    char message[192];
};

GTA6PC_API void gta6pc_detect_hardware(Gta6pcHardwareInfoC* outInfo);
GTA6PC_API void gta6pc_compute_vram_budget(
    int32_t profileIndex,
    uint64_t detectedVramMB,
    int32_t ultraLowVram,
    Gta6pcVramBudgetC* outBudget);
GTA6PC_API void gta6pc_analyze_binary_file(const char* filePath, Gta6pcBinaryReportC* outReport);
GTA6PC_API void gta6pc_compile_shader_source(
    const char* source,
    const char* backend,
    Gta6pcShaderReportC* outReport);
GTA6PC_API int32_t gta6pc_atomic_write_verified(
    const char* filePath,
    const char* jsonContent,
    char* outChecksumHex,
    int32_t checksumBufLen);
GTA6PC_API const char* gta6pc_map_dxgi_to_vulkan(const char* dxgiFormat);
GTA6PC_API const char* gta6pc_get_version();

} // extern "C"
