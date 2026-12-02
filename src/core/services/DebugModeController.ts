import { Mode, State } from "../models/State";
import { DebugInfo, SystemInfoPort } from "../ports/SystemInfoPort";
import { wrap } from "../util/util";
import { logger } from "../util/Logger";
import { DisplayService } from "./DisplayService";
import { MaxTemperatureTracker } from "./MaxTemperatureTracker";

// Debug mode: a long press of the action button takes over the LCD to show
// Pi diagnostics, paged through with the volume knob (one page per detent).
const DEBUG_REFRESH_INTERVAL_MS = 3000;
type DebugPage = "temp" | "throttle" | "uptime" | "memory" | "disk" | "wifi" | "audio" | "maxtemp";
const DEBUG_PAGES: DebugPage[] = ["temp", "throttle", "uptime", "memory", "disk", "wifi", "audio", "maxtemp"];

function modeLabel(mode: Mode): string {
    return mode == "internet_radio" ? "Radio" : "BT";
}

export type DisplayLines = [string, string | undefined, { blink?: boolean } | undefined];

export class DebugModeController {

    private debugPageIndex = 0;
    private debugRefreshHandle: ReturnType<typeof setInterval> | undefined;
    private lastDebugInfo: DebugInfo | undefined;

    private displayService!: DisplayService;

    constructor(
        private state: State,
        private systemInfoPort: SystemInfoPort,
        private maxTemperatureTracker: MaxTemperatureTracker
    ) {}

    // Resolves the construction-order cycle with DisplayService (which needs
    // a DebugModeController reference to render debug pages) - called once,
    // immediately after both are constructed.
    setDisplayService(displayService: DisplayService): void {
        this.displayService = displayService;
    }

    enter(): void {
        this.state.debugMode = true;
        this.debugPageIndex = 0;
        this.lastDebugInfo = undefined;
        this.refreshDebugInfo();
        this.displayService.refresh();
        if(this.debugRefreshHandle) {
            return;
        }
        this.debugRefreshHandle = setInterval(() => this.refreshDebugInfo(), DEBUG_REFRESH_INTERVAL_MS);
    }

    exit(): void {
        this.state.debugMode = false;
        if(this.debugRefreshHandle) {
            clearInterval(this.debugRefreshHandle);
            this.debugRefreshHandle = undefined;
        }
        this.displayService.refresh();
    }

    page(delta: number): void {
        this.debugPageIndex = wrap(0, DEBUG_PAGES.length - 1, this.debugPageIndex, delta > 0 ? 1 : -1);
        this.displayService.refresh();
    }

    private refreshDebugInfo(): void {
        if(!this.state.debugMode) {
            return;
        }
        this.systemInfoPort.getDebugInfo()
            .then((info) => {
                this.lastDebugInfo = info;
                this.maxTemperatureTracker.record(info.cpuTempC, this.state.mode);
                if(this.state.debugMode) {
                    this.displayService.refresh();
                }
            })
            .catch((err) => logger.error("[DebugModeController] Failed to read debug info:", err));
    }

    getDisplayLines(): DisplayLines {
        const info = this.lastDebugInfo;
        if(!info) {
            return ["Debug", "Loading...", undefined];
        }

        const page = DEBUG_PAGES[this.debugPageIndex] ?? "temp";
        switch(page) {
            case "temp": {
                const flag = info.throttled.throttled || info.throttled.underVoltage ? "!" : "";
                return ["CPU Temp" + flag, `${info.cpuTempC.toFixed(1)}C  ${info.cpuFreqMhz}MHz`, undefined];
            }
            case "throttle": {
                const flags = (t: typeof info.throttled) => `${t.underVoltage ? "UV " : ""}${t.frequencyCapped ? "FC " : ""}${t.throttled ? "TH " : ""}${t.softTempLimit ? "ST" : ""}`.trim();
                const now = flags(info.throttled) || "OK";
                const boot = flags(info.throttledSinceBoot) || "OK";
                return ["Throttle: " + now, "Since boot: " + boot, undefined];
            }
            case "uptime": {
                const totalMinutes = Math.floor(info.uptimeSeconds / 60);
                const days = Math.floor(totalMinutes / 1440);
                const hours = Math.floor((totalMinutes % 1440) / 60);
                const minutes = totalMinutes % 60;
                return ["Uptime", `${days}d ${hours}h ${minutes}m`, undefined];
            }
            case "memory": {
                const load = info.loadAverage.map((l) => l.toFixed(2)).join(" ");
                return ["Memory", `${info.memory.usedMb}/${info.memory.totalMb}MB L:${load}`, undefined];
            }
            case "disk":
                return ["Disk", `${info.disk.usedMb}/${info.disk.totalMb}MB used`, undefined];
            case "wifi": {
                const signal = info.wifi.dbm !== undefined ? `${info.wifi.dbm}dBm` : "N/A";
                return ["WiFi " + (info.wifi.ssid ?? "N/A"), `${signal} ${info.wifi.ip ?? ""}`, undefined];
            }
            case "audio":
                return ["Audio Device", info.audioDeviceDetected ? "Detected" : "NOT FOUND", undefined];
            case "maxtemp": {
                const max = this.maxTemperatureTracker.get();
                if(!max) {
                    return ["Max Temp", "No data yet", undefined];
                }
                const hh = max.reachedAt.getHours().toString().padStart(2, "0");
                const mm = max.reachedAt.getMinutes().toString().padStart(2, "0");
                return ["Max Temp", `${max.tempC.toFixed(1)}C ${hh}:${mm} ${modeLabel(max.mode)}`, undefined];
            }
        }
    }
}
