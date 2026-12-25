import type { SupportStatus } from '../types';

export interface SystemSubsystem {
  id: string;
  name: string;
  xboxInterface: string;
  pcLayer: string;
  status: SupportStatus;
  readOnlySafe: boolean;
  summary: string;
  limitations: string;
  cppInterface: string;
}

export const SYSTEM_SUBSYSTEMS: SystemSubsystem[] = [
  {
    id: 'fs',
    name: 'Filesystem Compatibility',
    xboxInterface: 'XContent / FATX / Game:\\ VFS',
    pcLayer: 'Win32 Read-Only Virtual File System',
    status: 'Implemented',
    readOnlySafe: true,
    summary: 'Maps console mount roots (D:\\, T:\\, U:\\, Game:\\) to sandboxed read-only host directories with case-insensitive lookup.',
    limitations: 'Encrypted retail STFS/XVD packages remain unread; only homebrew/unencrypted files are mounted.',
    cppInterface: `struct IVirtualFileSystem {\n  virtual bool MountReadOnly(const std::wstring& root, std::string_view alias) = 0;\n  virtual std::unique_ptr<IFileHandle> Open(std::string_view vpath) const = 0;\n  virtual std::vector<FileEntry> Enumerate(std::string_view dir) const = 0;\n};`,
  },
  {
    id: 'mem',
    name: 'Memory Management',
    xboxInterface: 'MmAllocateContiguousMemoryEx / Physical Alias',
    pcLayer: 'VirtualAlloc / Shared Heap Arena',
    status: 'Partial',
    readOnlySafe: true,
    summary: 'Models 64 MB / 512 MB / 5 GB+ virtual address spaces with page permission checks and alignment traps.',
    limitations: 'True unified CPU/GPU coherent physical pages require ReBAR or explicit shadow synchronization on PC.',
    cppInterface: `struct IMemoryBus {\n  virtual uintptr_t MapRegion(uint64_t guestAddr, size_t size, PagePerm perm) = 0;\n  virtual bool Read(uint64_t addr, void* out, size_t size) const = 0;\n  virtual bool Write(uint64_t addr, const void* in, size_t size) = 0;\n};`,
  },
  {
    id: 'input',
    name: 'Game Controller Input',
    xboxInterface: 'XInput / Gaming.Input.Gamepad',
    pcLayer: 'XInput 1.4 / Windows.Gaming.Input / Web Gamepad API',
    status: 'Implemented',
    readOnlySafe: true,
    summary: 'Direct low-latency mapping for sticks, triggers, bumpers, D-pad, face buttons, and configurable deadzone.',
    limitations: 'Impulse trigger haptics require Windows.Gaming.Input on native Windows builds.',
    cppInterface: `struct IControllerHost {\n  virtual bool PollState(uint32_t userIndex, GamepadState& out) = 0;\n  virtual void SetDeadzone(float inner, float outer) = 0;\n  virtual void SetRumble(uint32_t userIndex, float low, float high) = 0;\n};`,
  },
  {
    id: 'audio',
    name: 'Audio Systems',
    xboxInterface: 'XMA / XAudio2 / DirectSound (MCPX)',
    pcLayer: 'WASAPI / XAudio2.9 Redistributable',
    status: 'Partial',
    readOnlySafe: true,
    summary: 'Defines voice mixing graph, PCM buffer queuing, and stereo/5.1 output contracts.',
    limitations: 'Proprietary XMA2 hardware DSP decoding requires licensed or clean-room software decoder module.',
    cppInterface: `struct IAudioBackend {\n  virtual bool OpenStream(uint32_t sampleRate, uint16_t channels) = 0;\n  virtual void SubmitPCM(const float* samples, size_t frames) = 0;\n  virtual uint32_t QueuedFrames() const = 0;\n};`,
  },
  {
    id: 'net',
    name: 'Networking Interfaces',
    xboxInterface: 'Winsock Xbox / System Link LAN',
    pcLayer: 'WinSock2 Local Loopback & LAN Only',
    status: 'Research',
    readOnlySafe: true,
    summary: 'Stubbed interface strictly for lawful offline System Link/LAN research tests.',
    limitations: 'Xbox Live services, authentication tokens, and account APIs are intentionally excluded.',
    cppInterface: `struct ILocalNetworkHost {\n  virtual bool BindLanSocket(uint16_t port) = 0;\n  virtual int SendTo(const void* data, size_t len, uint32_t ip, uint16_t port) = 0;\n  virtual void Shutdown() = 0;\n};`,
  },
  {
    id: 'gfx',
    name: 'Graphics Interfaces',
    xboxInterface: 'NV2A / Xenos / D3D11.X / D3D12.X',
    pcLayer: 'Direct3D 12, Direct3D 11, Vulkan 1.3',
    status: 'Partial',
    readOnlySafe: true,
    summary: 'Modular backend abstraction covering queues, descriptors, PSOs, barriers, and translated shaders.',
    limitations: 'EDRAM tile residency and console-exclusive root pointer fast paths require emulation passes.',
    cppInterface: `struct IGraphicsBackend {\n  virtual bool Initialize(const BackendConfig& cfg) = 0;\n  virtual ShaderHandle CompileShader(const TranslatedShader& ir) = 0;\n  virtual void SubmitCommandList(const CommandBuffer& list) = 0;\n};`,
  },
  {
    id: 'time',
    name: 'Timing & Synchronization',
    xboxInterface: 'KeQueryPerformanceCounter / RDTSC',
    pcLayer: 'QueryPerformanceCounter / std::chrono::steady_clock',
    status: 'Implemented',
    readOnlySafe: true,
    summary: 'Monotonic high-resolution clock scaling, VSync pacing, and deterministic frame-delta hooks.',
    limitations: 'Fixed console tick-rate physics loops may require frame-rate capping.',
    cppInterface: `struct ISystemClock {\n  virtual uint64_t QueryCounter() const = 0;\n  virtual uint64_t QueryFrequency() const = 0;\n  virtual void SleepUntil(uint64_t targetTick) = 0;\n};`,
  },
  {
    id: 'api',
    name: 'System API Compatibility',
    xboxInterface: 'xboxkrnl.exe / xgameplatform.dll',
    pcLayer: 'Clean-Room Thunk Dispatcher (HLE)',
    status: 'Experimental',
    readOnlySafe: true,
    summary: 'Routes documented thread, synchronization, and file calls from guest binaries to safe Win32 equivalents.',
    limitations: 'Undocumented console syscalls, DRM checks, and security attestation calls return STATUS_NOT_IMPLEMENTED.',
    cppInterface: `struct IKernelThunkTable {\n  virtual bool RegisterThunk(uint32_t ordinal, ThunkFn handler) = 0;\n  virtual int32_t Dispatch(uint32_t ordinal, GuestContext& ctx) = 0;\n};`,
  },
];
