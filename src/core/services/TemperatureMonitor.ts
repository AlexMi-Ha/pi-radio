import { State } from "../models/State";
import { DisplayPort } from "../ports/DisplayPort";
import { SystemInfoPort } from "../ports/SystemInfoPort";
import { logger } from "../util/Logger";
import { MaxTemperatureTracker } from "./MaxTemperatureTracker";

// Independent of debug mode: a periodic check during normal use that warns
// (via a transient banner) when CPU temperature - used as a proxy for how
// warm the PLA case is getting, not a direct case measurement - crosses a
// threshold. Kept short/frequent-but-cheap since it just reads a sysfs file.
const TEMP_WARNING_CHECK_INTERVAL_MS = 15 * 1000;
const TEMP_WARNING_DISPLAY_DURATION_MS = 4000;
export const DEFAULT_TEMP_WARNING_C = 55;

export class TemperatureMonitor {

    private tempWarningCheckHandle: ReturnType<typeof setInterval> | undefined;

    constructor(
        private state: State,
        private systemInfoPort: SystemInfoPort,
        private displayPort: DisplayPort,
        private thresholdC: number,
        private maxTemperatureTracker: MaxTemperatureTracker
    ) {}

    start(): void {
        if(this.tempWarningCheckHandle) {
            return;
        }
        this.tempWarningCheckHandle = setInterval(() => {
            if(this.state.debugMode) {
                return;
            }
            this.systemInfoPort.getCpuTempC()
                .then((tempC) => {
                    this.maxTemperatureTracker.record(tempC, this.state.mode);
                    if(tempC >= this.thresholdC) {
                        this.displayPort.showTransient("Warning", `Case warm ${tempC.toFixed(0)}C`, TEMP_WARNING_DISPLAY_DURATION_MS);
                    }
                })
                .catch((err) => logger.error("[TemperatureMonitor] Failed to read CPU temperature:", err));
        }, TEMP_WARNING_CHECK_INTERVAL_MS);
    }

    stop(): void {
        if(this.tempWarningCheckHandle) {
            clearInterval(this.tempWarningCheckHandle);
            this.tempWarningCheckHandle = undefined;
        }
    }
}
