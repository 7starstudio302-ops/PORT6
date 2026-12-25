#include "Core/Engine.hpp"
#include "Core/Exports.h"
#include <cassert>
#include <cmath>
#include <cstring>
#include <iostream>
#include <vector>

int main() {
    // 1. VRAM budget calculation & Ultra Low VRAM tightening
    const auto normal = gta6pc::ComputeVramBudget(gta6pc::VramProfile::GB8, 8192, false);
    const auto ultra = gta6pc::ComputeVramBudget(gta6pc::VramProfile::GB8, 8192, true);
    assert(!normal.exceedsHardware);
    assert(ultra.textureStreamingMB < normal.textureStreamingMB);
    assert(ultra.unloadingPolicy == "Aggressive");

    const auto over = gta6pc::ComputeVramBudget(gta6pc::VramProfile::GB16, 4096, false);
    assert(over.exceedsHardware);

    // 2. Entropy & synthetic PE64 Xbox header analysis
    std::vector<uint8_t> zeros(32, 0);
    assert(gta6pc::ComputeShannonEntropy(zeros.data(), zeros.size()) == 0.0);

    std::vector<uint8_t> pe(256, 0);
    pe[0] = 'M';
    pe[1] = 'Z';
    pe[0x3C] = 0x80;
    pe[0x80] = 'P';
    pe[0x81] = 'E';
    pe[0x84] = 0x64;
    pe[0x85] = 0x86; // AMD64
    pe[0x86] = 2;    // 2 sections
    pe[0x98] = 0x0B;
    pe[0x99] = 0x02; // PE32+
    pe[0x98 + 68] = 14; // Xbox subsystem
    const auto peRep = gta6pc::AnalyzeBinaryBuffer(pe.data(), pe.size());
    assert(peRep.valid);
    assert(peRep.isPe64);
    assert(peRep.subsystem == 14);
    assert(peRep.architecture == "x86-64 (AMD64)");

    // 3. DXBC container check
    uint8_t dxbc[16]{'D', 'X', 'B', 'C'};
    const auto dxRep = gta6pc::AnalyzeBinaryBuffer(dxbc, sizeof(dxbc));
    assert(dxRep.valid);
    assert(dxRep.format == "DXBC / DXIL Container");

    // 4. Shader validator check
    const auto okShader = gta6pc::CompileShaderBasic(
        "cbuffer C : register(b0){}; Texture2D t : register(t0); float4 main() : SV_Target0 { return t.Sample(s, uv); }",
        "DX12");
    assert(okShader.success);
    assert(okShader.stage == "pixel");
    assert(okShader.resourceCount >= 2);

    const auto badShader = gta6pc::CompileShaderBasic("float4 main() : SV_Target0 { return float4(1);", "DX12");
    assert(!badShader.success);
    assert(badShader.errorCount > 0);

    // 5. Normal map unit vector renormalization
    uint8_t nr = 255, ng = 255, nb = 135;
    gta6pc::RenormalizeNormalPixel(nr, ng, nb);
    const float vx = (nr / 255.0f) * 2.0f - 1.0f;
    const float vy = (ng / 255.0f) * 2.0f - 1.0f;
    const float vz = (nb / 255.0f) * 2.0f - 1.0f;
    const float len = std::sqrt(vx * vx + vy * vy + vz * vz);
    assert(std::abs(len - 1.0f) < 0.04f);

    // 6. DXGI -> Vulkan format mapping
    assert(std::strcmp(gta6pc::MapDxgiToVulkan("DXGI_FORMAT_BC7_UNORM_SRGB"), "VK_FORMAT_BC7_SRGB_BLOCK") == 0);
    assert(std::strcmp(gta6pc::MapDxgiToVulkan("DXGI_FORMAT_BC5_UNORM"), "VK_FORMAT_BC5_UNORM_BLOCK") == 0);

    // 7. Checksum determinism
    assert(gta6pc::ComputeChecksumHex("{\"save\":1}") == gta6pc::ComputeChecksumHex("{\"save\":1}"));
    assert(gta6pc::ComputeChecksumHex("{\"save\":1}") != gta6pc::ComputeChecksumHex("{\"save\":2}"));

    // 8. Exported C ABI version & exact P/Invoke struct layout checks
    static_assert(sizeof(Gta6pcVramBudgetC) == 144, "Gta6pcVramBudgetC ABI size mismatch with NativeInterop.cs");
    static_assert(sizeof(Gta6pcHardwareInfoC) == 448, "Gta6pcHardwareInfoC ABI size mismatch with NativeInterop.cs");
    static_assert(sizeof(Gta6pcBinaryReportC) == 280, "Gta6pcBinaryReportC ABI size mismatch with NativeInterop.cs");
    static_assert(sizeof(Gta6pcShaderReportC) == 248, "Gta6pcShaderReportC ABI size mismatch with NativeInterop.cs");
    assert(gta6pc_get_version() != nullptr);

    std::cout << "ALL 8 NATIVE C++20 ENGINE TESTS + 4 ABI STATIC ASSERTS PASSED" << std::endl;
    return 0;
}
