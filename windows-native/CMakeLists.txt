cmake_minimum_required(VERSION 3.24)
project(GTA6PC_Windows LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

enable_testing()

# Shared Native Windows Engine DLL (loaded via P/Invoke by GTA6-PC.exe .NET 8 WPF Launcher)
add_library(gta6pc_engine SHARED
    src/Core/Engine.cpp
)
target_include_directories(gta6pc_engine PUBLIC \${CMAKE_CURRENT_SOURCE_DIR}/src)
target_compile_definitions(gta6pc_engine PRIVATE GTA6PC_ENGINE_EXPORTS)

if(WIN32)
    target_link_libraries(gta6pc_engine PRIVATE dxgi d3d12)
    target_compile_definitions(gta6pc_engine PRIVATE WIN32_LEAN_AND_MEAN NOMINMAX _CRT_SECURE_NO_WARNINGS)
endif()

# Native C++20 Engine Automated Tests
add_executable(gta6pc_tests
    tests/engine_tests.cpp
    src/Core/Engine.cpp
)
target_include_directories(gta6pc_tests PUBLIC \${CMAKE_CURRENT_SOURCE_DIR}/src)
if(WIN32)
    target_link_libraries(gta6pc_tests PRIVATE dxgi d3d12)
    target_compile_definitions(gta6pc_tests PRIVATE WIN32_LEAN_AND_MEAN NOMINMAX _CRT_SECURE_NO_WARNINGS)
endif()

add_test(NAME NativeEngineTests COMMAND gta6pc_tests)
