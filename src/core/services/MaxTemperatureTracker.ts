import { Mode } from "../models/State";

export interface MaxTempReading {
    tempC: number;
    reachedAt: Date;
    mode: Mode;
}

// Tracks the highest CPU temperature seen since this process started (i.e.
// "since boot" for practical purposes, since the app restarts on reboot).
// Fed by whichever sampler is currently active - TemperatureMonitor's 15s
// poll outside debug mode, DebugModeController's 3s refresh while in it -
// so the max stays accurate across mode switches without any extra polling.
export class MaxTemperatureTracker {

    private reading: MaxTempReading | undefined;

    record(tempC: number, mode: Mode): void {
        if(!this.reading || tempC > this.reading.tempC) {
            this.reading = { tempC, reachedAt: new Date(), mode };
        }
    }

    get(): MaxTempReading | undefined {
        return this.reading;
    }
}
