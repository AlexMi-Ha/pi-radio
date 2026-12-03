import { Mode, State } from "../models/State";
import { DisplayLines } from "../models/DisplayLines";
import { DisplayPort } from "../ports/DisplayPort";
import { PresetPort } from "../ports/PresetPort";
import { clamp } from "../util/util";
import { DebugDisplaySource } from "./DebugDisplay";

// HD44780-compatible character ROMs (shared by both the PCF8574 and
// AiP31068L LCD adapters) map 0xFF to a solid filled square - using it here
// (rather than e.g. "█", which isn't representable as a single byte) keeps
// RadioController's bar string paintable as-is by both adapters' writeChars.
const VOLUME_BAR_WIDTH = 16;
const VOLUME_BAR_FILLED_CHAR = "\xFF";

// Indeterminate "loading" indicator shown on line 2 while a station connects:
// a short filled segment slides across the line, repeating until playback
// starts (or the mode/preset/power changes away from it).
const LOADING_BAR_WIDTH = 16;
const LOADING_BAR_SEGMENT_WIDTH = 4;
const LOADING_BAR_ANIMATION_INTERVAL_MS = 150;

export class DisplayService {

    private loadingAnimationHandle: ReturnType<typeof setInterval> | undefined;
    private loadingAnimationPos = 0;

    constructor(
        private state: State,
        private displayPort: DisplayPort,
        private presetPort: PresetPort,
        private debugDisplaySource: DebugDisplaySource,
        private volumeMax: number
    ) {}

    refresh(): void {
        const [line1, line2, options] = this.displayLines();
        if(this.state.muted) {
            this.displayPort.showLines(line1, "MUTED", { blink: true });
        }else if(options) {
            this.displayPort.showLines(line1, line2, options);
        }else {
            this.displayPort.showLines(line1, line2);
        }
    }

    showVolumeTransient(durationMs: number): void {
        this.displayPort.showTransient("Volume", this.volumeBar(this.state.volume), durationMs);
    }

    showModeTransient(mode: Mode): void {
        this.displayPort.showTransient(this.modeLabel(mode));
    }

    startLoading(): void {
        if(this.loadingAnimationHandle) {
            return;
        }
        this.loadingAnimationPos = 0;
        this.loadingAnimationHandle = setInterval(() => {
            this.loadingAnimationPos = (this.loadingAnimationPos + 1) % (LOADING_BAR_WIDTH - LOADING_BAR_SEGMENT_WIDTH + 1);
            this.refresh();
        }, LOADING_BAR_ANIMATION_INTERVAL_MS);
    }

    stopLoading(): void {
        if(this.loadingAnimationHandle) {
            clearInterval(this.loadingAnimationHandle);
            this.loadingAnimationHandle = undefined;
        }
    }

    private volumeBar(volume: number): string {
        const filled = Math.round(clamp(0, this.volumeMax, volume) / this.volumeMax * VOLUME_BAR_WIDTH);
        return VOLUME_BAR_FILLED_CHAR.repeat(filled) + " ".repeat(VOLUME_BAR_WIDTH - filled);
    }

    private loadingBar(): string {
        const before = " ".repeat(this.loadingAnimationPos);
        const after = " ".repeat(LOADING_BAR_WIDTH - LOADING_BAR_SEGMENT_WIDTH - this.loadingAnimationPos);
        return before + VOLUME_BAR_FILLED_CHAR.repeat(LOADING_BAR_SEGMENT_WIDTH) + after;
    }

    private modeLabel(mode: Mode): string {
        return mode == "internet_radio" ? "Internet Radio" : "Bluetooth";
    }

    private displayLines(): DisplayLines {
        if(this.state.debugMode) {
            return this.debugDisplaySource.getDisplayLines();
        }
        if(this.state.mode == "internet_radio") {
            const name = this.presetPort.getNameByPreset("internet_radio", this.state.preset);
            const value = this.presetPort.getValueByPreset("internet_radio", this.state.preset);
            const station = name || value || "No station set";
            const line2 = this.state.nowPlaying.loading ? this.loadingBar() : this.state.nowPlaying.title;
            return [station, line2, undefined];
        }else {
            if(this.state.pairing) {
                return ["Pairing", this.state.nowPlaying.title, { blink: true }];
            }else if(this.state.connected) {
                return ["Paired", this.state.nowPlaying.title, undefined];
            }else {
                return ["Bluetooth", "Not Paired", undefined];
            }
        }
    }
}
