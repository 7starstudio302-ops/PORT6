#pragma once
#include <cstdint>
#include <string>

namespace gta6pc {

enum class VramProfile { GB4 = 0, GB8 = 1, GB12 = 2, GB16 = 3, AutoDetect = 4 };

struct VramBudget {
    uint64_t targetBudgetMB = 8192;
    uint64_t detectedVramMB = 8192;
    uint64_t textureStreamingMB = 3072;
    uint64_t textureCacheMB = 768;
    uint64_t geometryStreamingMB = 1024;
    uint64_t renderTargetsMB = 1024;
    uint64_t shadowMapMB = 640;
    uint64_t reflectionMB = 384;
    uint64_t shaderCacheMB = 512;
    uint64_t osReserveMB = 1024;
    uint64_t backgroundMemoryMB = 256;
    float mipBias = 0.5f;
    int renderScalePercent = 85;
    bool ultraLowVram = false;
    bool exceedsHardware = false;
    std::string textureResolutionCap = "2048px";
    std::string unloadingPolicy = "Adaptive";
};

struct BinaryReport {
    bool valid = false;
    bool isPe64 = false;
    uint16_t machine = 0;
    uint16_t subsystem = 0;
    uint16_t sectionCount = 0;
    double entropyBitsPerByte = 0.0;
    std::string format;
    std::string architecture;
    std::string assessment;
};

struct ShaderReport {
    bool success = false;
    std::string stage;
    std::string cacheHash;
    uint32_t irOpCount = 0;
    uint32_t resourceCount = 0;
    uint32_t errorCount = 0;
    std::string message;
};

uint32_t ComputeFnv1a(const std::string& text);
std::string ComputeChecksumHex(const std::string& payload);
double ComputeShannonEntropy(const uint8_t* data, size_t size);
VramBudget ComputeVramBudget(VramProfile profile, uint64_t detectedVramMB, bool ultraLow);
BinaryReport AnalyzeBinaryBuffer(const uint8_t* data, size_t size);
ShaderReport CompileShaderBasic(const std::string& source, const std::string& backend);
void RenormalizeNormalPixel(uint8_t& r, uint8_t& g, uint8_t& b);
const char* MapDxgiToVulkan(const char* dxgiFormat);

} // namespace gta6pc
