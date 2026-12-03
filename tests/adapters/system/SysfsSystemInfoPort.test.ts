import { SysfsSystemInfoPort } from "../../../src/adapters/system/SysfsSystemInfoPort";

const files: Record<string, string> = {};

jest.mock("fs", () => ({
    promises: {
        readFile: jest.fn((path: string) => {
            const content = (global as any).__mockFiles[path];
            return content !== undefined ? Promise.resolve(content) : Promise.reject(new Error(`ENOENT: ${path}`));
        }),
    },
}));

const execResults: Record<string, { stdout: string } | Error> = {};

jest.mock("child_process", () => ({
    exec: jest.fn(),
}));

jest.mock("util", () => ({
    ...jest.requireActual("util"),
    promisify: (fn: any) => (cmd: string, _opts: any) => {
        const matchKey = Object.keys((global as any).__mockExec).find((k) => cmd.startsWith(k));
        const result = matchKey ? (global as any).__mockExec[matchKey] : undefined;
        if (!result) return Promise.reject(new Error(`no mock for: ${cmd}`));
        if (result instanceof Error) return Promise.reject(result);
        return Promise.resolve(result);
    },
}));

jest.mock("os", () => ({
    ...jest.requireActual("os"),
    networkInterfaces: jest.fn(() => ({
        wlan0: [{ family: "IPv4", address: "192.168.1.42" }],
    })),
}));

describe("SysfsSystemInfoPort", () => {
    beforeEach(() => {
        (global as any).__mockFiles = {};
        (global as any).__mockExec = {};
    });

    function setFile(path: string, content: string) {
        (global as any).__mockFiles[path] = content;
    }

    function setExec(cmdPrefix: string, stdout: string) {
        (global as any).__mockExec[cmdPrefix] = { stdout };
    }

    test("getCpuTempC reads millidegrees from thermal_zone0 and converts to Celsius", async () => {
        setFile("/sys/class/thermal/thermal_zone0/temp", "48213\n");

        const port = new SysfsSystemInfoPort();
        const temp = await port.getCpuTempC();

        expect(temp).toBeCloseTo(48.213);
    });

    test("getDebugInfo decodes current and since-boot throttle flags from vcgencmd", async () => {
        setFile("/sys/class/thermal/thermal_zone0/temp", "48000");
        setFile("/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq", "1500000");
        setFile("/proc/uptime", "3661.5 1000.0");
        setFile("/proc/meminfo", "MemTotal:        997000 kB\nMemAvailable:    674000 kB\n");
        setFile("/proc/loadavg", "0.10 0.20 0.30 1/200 1234");
        setFile("/proc/asound/cards", " 0 [Audio+V3]: ...\n");
        setExec("vcgencmd get_throttled", "throttled=0x50005\n");
        setExec("df -m", " Filesystem 1M-blocks Used Available Use% Mounted on\n/dev/mmcblk0p3   30000 4000 26000  14% /var/lib/pi-radio\n");
        setExec("iwconfig", 'wlan0  IEEE 802.11  ESSID:"KitchenWiFi"\n          Link Quality=56/70  Signal level=-55 dBm\n');

        const port = new SysfsSystemInfoPort({ temperatureWarningC: 60 });
        const info = await port.getDebugInfo();

        // 0x50005 = 0b0101_0000_0000_0000_0101: bits 0,2 set (current), bits 16,18 set (since boot)
        expect(info.throttled).toEqual({ underVoltage: true, frequencyCapped: false, throttled: true, softTempLimit: false });
        expect(info.throttledSinceBoot).toEqual({ underVoltage: true, frequencyCapped: false, throttled: true, softTempLimit: false });
        expect(info.cpuTempC).toBeCloseTo(48);
        expect(info.cpuFreqMhz).toBe(1500);
        expect(info.uptimeSeconds).toBeCloseTo(3661.5);
        expect(info.memory).toEqual({ totalMb: 974, usedMb: 316, freeMb: 658 });
        expect(info.loadAverage).toEqual([0.1, 0.2, 0.3]);
        expect(info.disk).toEqual({ totalMb: 30000, usedMb: 4000, freeMb: 26000 });
        expect(info.wifi).toEqual({ ssid: "KitchenWiFi", signalPercent: 80, dbm: -55, ip: "192.168.1.42" });
        expect(info.audioDeviceDetected).toBe(true);
        expect(info.warningThresholdC).toBe(60);
    });

    test("getDebugInfo falls back gracefully when vcgencmd/iwconfig are unavailable", async () => {
        setFile("/sys/class/thermal/thermal_zone0/temp", "40000");
        setFile("/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq", "900000");
        setFile("/proc/uptime", "100 100");
        setFile("/proc/meminfo", "MemTotal:        997000 kB\nMemAvailable:    674000 kB\n");
        setFile("/proc/loadavg", "0 0 0 1/1 1");
        setFile("/proc/asound/cards", "");
        // No vcgencmd/df/iwconfig mocks registered - exec calls reject.

        const port = new SysfsSystemInfoPort();
        const info = await port.getDebugInfo();

        expect(info.throttled).toEqual({ underVoltage: false, frequencyCapped: false, throttled: false, softTempLimit: false });
        expect(info.disk).toEqual({ totalMb: 0, usedMb: 0, freeMb: 0 });
        expect(info.wifi).toEqual({ ip: "192.168.1.42" });
        expect(info.audioDeviceDetected).toBe(false);
    });
});
