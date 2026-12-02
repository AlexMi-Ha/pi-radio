import { ThrottleFlags } from "./ThrottleFlags";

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
