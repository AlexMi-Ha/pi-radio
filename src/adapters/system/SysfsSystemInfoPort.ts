import { exec } from "child_process";
import { promises as fs } from "fs";
import * as os from "os";
import { promisify } from "util";
import { SystemInfoPort } from "../../core/ports/SystemInfoPort";
import { DebugInfo } from "../../core/models/DebugInfo";
import { ThrottleFlags } from "../../core/models/ThrottleFlags";
import { logger } from "../../core/util/Logger";

const execAsync = promisify(exec);

// A spawned vcgencmd/iwconfig/df that hangs must never stall the 15s
// temp-warning check or the 3s debug-screen refresh it's called from.
const EXEC_TIMEOUT_MS = 2000;

export interface SysfsSystemInfoPortOptions {
    wifiInterface?: string;
    temperatureWarningC?: number;
    dataPath?: string;
}

function decodeThrottled(bits: number, shift: number): ThrottleFlags {
    return {
        underVoltage: (bits & (1 << (shift + 0))) !== 0,
        frequencyCapped: (bits & (1 << (shift + 1))) !== 0,
        throttled: (bits & (1 << (shift + 2))) !== 0,
        softTempLimit: (bits & (1 << (shift + 3))) !== 0,
    };
}

export class SysfsSystemInfoPort implements SystemInfoPort {
    private readonly wifiInterface: string;
    private readonly warningThresholdC: number;
    private readonly dataPath: string;

    constructor(options: SysfsSystemInfoPortOptions = {}) {
        this.wifiInterface = options.wifiInterface ?? "wlan0";
        this.warningThresholdC = options.temperatureWarningC ?? 55;
        this.dataPath = options.dataPath ?? "/var/lib/pi-radio";
    }

    async getCpuTempC(): Promise<number> {
        const raw = await fs.readFile("/sys/class/thermal/thermal_zone0/temp", "utf-8");
        return parseInt(raw.trim(), 10) / 1000;
    }

    async getDebugInfo(): Promise<DebugInfo> {
        const [cpuTempC, cpuFreqMhz, throttledBits, uptimeSeconds, memory, loadAverage, disk, wifi, audioDeviceDetected] = await Promise.all([
            this.getCpuTempC(),
            this.readCpuFreqMhz(),
            this.readThrottledBits(),
            this.readUptimeSeconds(),
            this.readMemory(),
            this.readLoadAverage(),
            this.readDisk(),
            this.readWifi(),
            this.readAudioDeviceDetected(),
        ]);

        return {
            cpuTempC,
            cpuFreqMhz,
            throttled: decodeThrottled(throttledBits, 0),
            throttledSinceBoot: decodeThrottled(throttledBits, 16),
            uptimeSeconds,
            memory,
            loadAverage,
            disk,
            wifi,
            audioDeviceDetected,
            warningThresholdC: this.warningThresholdC,
        };
    }

    private async readCpuFreqMhz(): Promise<number> {
        const raw = await fs.readFile("/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq", "utf-8");
        return Math.round(parseInt(raw.trim(), 10) / 1000);
    }

    private async readThrottledBits(): Promise<number> {
        try {
            const { stdout } = await execAsync("vcgencmd get_throttled", { timeout: EXEC_TIMEOUT_MS });
            // Output looks like "throttled=0x50005"
            const match = stdout.trim().match(/0x[0-9a-fA-F]+/);
            return match ? parseInt(match[0], 16) : 0;
        } catch (err) {
            logger.warn("[SysfsSystemInfo] vcgencmd get_throttled failed:", err);
            return 0;
        }
    }

    private async readUptimeSeconds(): Promise<number> {
        const raw = await fs.readFile("/proc/uptime", "utf-8");
        return parseFloat(raw.trim().split(/\s+/)[0]!);
    }

    private async readMemory(): Promise<DebugInfo["memory"]> {
        const raw = await fs.readFile("/proc/meminfo", "utf-8");
        const totalKb = this.parseMeminfoField(raw, "MemTotal") ?? 0;
        const availableKb = this.parseMeminfoField(raw, "MemAvailable") ?? 0;
        const totalMb = Math.round(totalKb / 1024);
        const freeMb = Math.round(availableKb / 1024);
        return { totalMb, usedMb: totalMb - freeMb, freeMb };
    }

    private parseMeminfoField(raw: string, field: string): number | undefined {
        const match = raw.match(new RegExp(`^${field}:\\s*(\\d+)`, "m"));
        return match ? parseInt(match[1]!, 10) : undefined;
    }

    private async readLoadAverage(): Promise<[number, number, number]> {
        const raw = await fs.readFile("/proc/loadavg", "utf-8");
        const [one, five, fifteen] = raw.trim().split(/\s+/).map(Number);
        return [one ?? 0, five ?? 0, fifteen ?? 0];
    }

    private async readDisk(): Promise<DebugInfo["disk"]> {
        try {
            const { stdout } = await execAsync(`df -m ${this.dataPath}`, { timeout: EXEC_TIMEOUT_MS });
            const dataLine = stdout.trim().split("\n")[1];
            const columns = dataLine?.trim().split(/\s+/) ?? [];
            const totalMb = parseInt(columns[1] ?? "0", 10);
            const usedMb = parseInt(columns[2] ?? "0", 10);
            const freeMb = parseInt(columns[3] ?? "0", 10);
            return { totalMb, usedMb, freeMb };
        } catch (err) {
            logger.warn(`[SysfsSystemInfo] df ${this.dataPath} failed:`, err);
            return { totalMb: 0, usedMb: 0, freeMb: 0 };
        }
    }

    private async readWifi(): Promise<DebugInfo["wifi"]> {
        try {
            const { stdout } = await execAsync(`iwconfig ${this.wifiInterface}`, { timeout: EXEC_TIMEOUT_MS });
            const ssidMatch = stdout.match(/ESSID:"([^"]*)"/);
            const qualityMatch = stdout.match(/Link Quality=(\d+)\/(\d+)/);
            const signalMatch = stdout.match(/Signal level=(-?\d+)\s*dBm/);

            const wifi: DebugInfo["wifi"] = {};
            if (ssidMatch) wifi.ssid = ssidMatch[1]!;
            if (qualityMatch) wifi.signalPercent = Math.round((parseInt(qualityMatch[1]!, 10) / parseInt(qualityMatch[2]!, 10)) * 100);
            if (signalMatch) wifi.dbm = parseInt(signalMatch[1]!, 10);
            const ip = this.readLocalIp();
            if (ip) wifi.ip = ip;
            return wifi;
        } catch (err) {
            logger.warn(`[SysfsSystemInfo] iwconfig ${this.wifiInterface} failed:`, err);
            const wifi: DebugInfo["wifi"] = {};
            const ip = this.readLocalIp();
            if (ip) wifi.ip = ip;
            return wifi;
        }
    }

    private readLocalIp(): string | undefined {
        const interfaces = os.networkInterfaces()[this.wifiInterface];
        return interfaces?.find((i) => i.family === "IPv4")?.address;
    }

    private async readAudioDeviceDetected(): Promise<boolean> {
        try {
            const raw = await fs.readFile("/proc/asound/cards", "utf-8");
            return raw.trim().length > 0;
        } catch (err) {
            logger.warn("[SysfsSystemInfo] reading /proc/asound/cards failed:", err);
            return false;
        }
    }
}
