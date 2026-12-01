export interface ThrottleFlags {
    underVoltage: boolean;
    frequencyCapped: boolean;
    throttled: boolean;
    softTempLimit: boolean;
}

export interface DebugInfo {
    cpuTempC: number;
    cpuFreqMhz: number;
    throttled: ThrottleFlags;
    throttledSinceBoot: ThrottleFlags;
    uptimeSeconds: number;
    memory: { totalMb: number; usedMb: number; freeMb: number };
    loadAverage: [number, number, number];
    disk: { totalMb: number; usedMb: number; freeMb: number };
    wifi: { ssid?: string; signalPercent?: number; dbm?: number; ip?: string };
    audioDeviceDetected: boolean;
    warningThresholdC: number;
}

// Deliberately split in two: getCpuTempC() is called frequently (every ~15s,
// for the overheating-warning check) and must stay cheap (a sysfs read, no
// process spawn), while getDebugInfo() is only called while the debug-mode
// LCD screen is active or on a GET /api/debug hit, and can afford to shell
// out to vcgencmd/iwconfig/df.
export interface SystemInfoPort {
    getCpuTempC(): Promise<number>;
    getDebugInfo(): Promise<DebugInfo>;
}
