import * as os from "os";
import { SystemInfoPort } from "../../core/ports/SystemInfoPort";
import { DebugInfo } from "../../core/models/DebugInfo";

export class MockSystemInfoPort implements SystemInfoPort {
    async getCpuTempC(): Promise<number> {
        return 45;
    }

    async getDebugInfo(): Promise<DebugInfo> {
        const totalMb = Math.round(os.totalmem() / 1024 / 1024);
        const freeMb = Math.round(os.freemem() / 1024 / 1024);

        return {
            cpuTempC: await this.getCpuTempC(),
            cpuFreqMhz: 1500,
            throttled: { underVoltage: false, frequencyCapped: false, throttled: false, softTempLimit: false },
            throttledSinceBoot: { underVoltage: false, frequencyCapped: false, throttled: false, softTempLimit: false },
            uptimeSeconds: os.uptime(),
            memory: { totalMb, usedMb: totalMb - freeMb, freeMb },
            loadAverage: os.loadavg() as [number, number, number],
            disk: { totalMb: 30000, usedMb: 5000, freeMb: 25000 },
            wifi: { ssid: "Mock WiFi", signalPercent: 80, dbm: -55, ip: "192.168.1.42" },
            audioDeviceDetected: true,
            warningThresholdC: 55,
        };
    }
}
