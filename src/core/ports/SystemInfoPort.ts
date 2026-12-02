import { DebugInfo } from "../models/DebugInfo";

// Deliberately split in two: getCpuTempC() is called frequently (every ~15s,
// for the overheating-warning check) and must stay cheap (a sysfs read, no
// process spawn), while getDebugInfo() is only called while the debug-mode
// LCD screen is active or on a GET /api/debug hit, and can afford to shell
// out to vcgencmd/iwconfig/df.
export interface SystemInfoPort {
    getCpuTempC(): Promise<number>;
    getDebugInfo(): Promise<DebugInfo>;
}
