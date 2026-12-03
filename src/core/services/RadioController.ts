import { isPresetMode, Mode, Power, State } from "../models/State";
import { ApiPort } from "../ports/ApiPort";
import { AudioPort } from "../ports/AudioPort";
import { DisplayPort } from "../ports/DisplayPort";
import { InputPort } from "../ports/InputPort";
import { OutputPort } from "../ports/OutputPort";
import { PresetPort } from "../ports/PresetPort";
import { SettingsPort } from "../ports/SettingsPort";
import { SystemInfoPort } from "../ports/SystemInfoPort";
import { AsyncProcessor } from "../util/AsyncProcessor";
import { clamp, wrap } from "../util/util";
import { logger } from "../util/Logger";
import { DebugModeController } from "./DebugModeController";
import { DisplayService } from "./DisplayService";
import { MaxTemperatureTracker } from "./MaxTemperatureTracker";
import { PairingManager } from "./PairingManager";
import { DEFAULT_TEMP_WARNING_C, TemperatureMonitor } from "./TemperatureMonitor";

const MODES: Mode[] = ["internet_radio", "bluetooth"];

const VOLUME_DISPLAY_DURATION_MS = 5000;
// Capped at 96 (not 100) so it divides evenly into the 16-square display bar
// (96 / 16 = 6) - every volume unit maps to exactly 1/6 of a square, instead
// of rounding unevenly against 100.
const VOLUME_MAX = 96;

export class RadioController {

    private inputPort : InputPort;
    private outputPort : OutputPort;
    private displayPort : DisplayPort;
    private audioPort : AudioPort;
    private apiPort: ApiPort;
    private presetPort: PresetPort;
    private settingsPort: SettingsPort;

    private powerAsyncProcessor: AsyncProcessor;
    private modeAsyncProcessor: AsyncProcessor;
    private volumeAsyncProcessor: AsyncProcessor;
    private muteAsyncProcessor: AsyncProcessor;
    private presetAsyncProcessor: AsyncProcessor;
    private pairingAsyncProcessor: AsyncProcessor;

    private debugModeController: DebugModeController;
    private displayService: DisplayService;
    private temperatureMonitor: TemperatureMonitor;
    private pairingManager: PairingManager;

    private state: State;

    constructor(params: {
        inputPort: InputPort,
        outputPort: OutputPort,
        displayPort: DisplayPort,
        audioPort: AudioPort,
        apiPort: ApiPort,
        presetPort: PresetPort,
        settingsPort: SettingsPort,
        systemInfoPort: SystemInfoPort,
        state: State,
        temperatureWarningC?: number
    }) {
        this.inputPort = params.inputPort;
        this.outputPort = params.outputPort;
        this.displayPort = params.displayPort;
        this.audioPort = params.audioPort;
        this.apiPort = params.apiPort;
        this.presetPort = params.presetPort;
        this.settingsPort = params.settingsPort;
        this.state = params.state;

        this.powerAsyncProcessor = new AsyncProcessor();
        this.modeAsyncProcessor = new AsyncProcessor();
        this.volumeAsyncProcessor = new AsyncProcessor();
        this.muteAsyncProcessor = new AsyncProcessor();
        this.presetAsyncProcessor = new AsyncProcessor();
        this.pairingAsyncProcessor = new AsyncProcessor();

        const maxTemperatureTracker = new MaxTemperatureTracker();
        // this.displayService isn't assigned until the next statement, but the
        // closure below isn't invoked until later (enter()/exit()/page()), by
        // which point it's set - this lets DebugModeController depend on a
        // plain callback instead of a DisplayService reference.
        this.debugModeController = new DebugModeController(this.state, params.systemInfoPort, maxTemperatureTracker, () => this.displayService.refresh());
        this.displayService = new DisplayService(this.state, this.displayPort, this.presetPort, this.debugModeController, VOLUME_MAX);
        this.temperatureMonitor = new TemperatureMonitor(this.state, params.systemInfoPort, this.displayPort, params.temperatureWarningC ?? DEFAULT_TEMP_WARNING_C, maxTemperatureTracker);
        this.pairingManager = new PairingManager(this.state, this.outputPort, this.displayService);
    }

    public init() {
        this.configureInputAdapter();
        this.configureApiAdapter();

        this.presetPort.onPresetsUpdated(() => {
            logger.log("[RadioController] Presets updated, reapplying current mode");
            this.modeAsyncProcessor.runSafe(() => this.onSetMode(this.state.mode, true));
        });

        this.audioPort.onNowPlayingChanged((info) => {
            this.state.nowPlaying = info;
            if(info.loading) {
                this.displayService.startLoading();
            }else {
                this.displayService.stopLoading();
            }
            this.displayService.refresh();
        });

        this.audioPort.onConnectionChanged((connected) => {
            logger.log(`[RadioController] Bluetooth connection changed: connected=${connected}`);
            this.state.connected = connected;
            if(connected) {
                this.pairingManager.clear();
                this.state.pairing = false;
                this.outputPort.setPairingState(false);
            }
            this.displayService.refresh();
        });

        // Apply the side effects (display/audio/output) matching the initial
        // state, since it was set directly on the State object rather than
        // through onSetPower().
        this.powerAsyncProcessor.runSafe(() => this.onSetPower(this.state.power));
    }

    private configureInputAdapter() {
        this.inputPort.onModeToggle(() => {
            if(this.state.power != "power") return;
            this.modeAsyncProcessor.runSafe(() => this.onSetMode(this.nextMode()));
        });
        this.inputPort.onActionPress(() => {
            if(this.state.power != "power") return;
            if(this.state.mode == "internet_radio") {
                this.presetAsyncProcessor.runSafe(() => this.onSetPreset(this.nextPreset()));
            }else if(this.state.mode == "bluetooth") {
                this.pairingAsyncProcessor.runSafe(() => this.onEnablePairing());
            }
        });
        this.inputPort.onActionLongPress(() => {
            if(this.state.power != "power") return;
            if(this.state.debugMode) {
                this.debugModeController.exit();
            }else {
                this.debugModeController.enter();
            }
        });
        this.inputPort.onVolumeChange((delta: number) => {
            if(this.state.power != "power") return;
            if(this.state.debugMode) {
                this.debugModeController.page(delta);
                return;
            }
            this.volumeAsyncProcessor.runSafe(() => this.onSetVolume(this.state.volume + delta));
        });
        this.inputPort.onVolumeMute(() => {
            if(this.state.power != "power") return;
            if(this.state.debugMode) {
                this.debugModeController.exit();
                return;
            }
            this.muteAsyncProcessor.runSafe(() => this.onSetMute(!this.state.muted));
        });
        this.inputPort.onPowerToggle(() => {
            if(this.state.power == "power") {
                this.powerAsyncProcessor.runSafe(() => this.onSetPower("idle"));
            }else {
                this.powerAsyncProcessor.runSafe(() => this.onSetPower("power"));
            }
        });
    }

    private configureApiAdapter() {
        this.apiPort.onSetPower(async (p) => this.powerAsyncProcessor.runSafe(() => this.onSetPower(p)));
        this.apiPort.onGetState(() => this.state);
        this.apiPort.onSetMode(async (m) => this.modeAsyncProcessor.runSafe(() => this.onSetMode(m)));
        this.apiPort.onSetPreset(async (p) => this.presetAsyncProcessor.runSafe(() => this.onSetPreset(p)));
        this.apiPort.onSetVolume(async (v) => this.volumeAsyncProcessor.runSafe(() => this.onSetVolume(v)));
        this.apiPort.onSetMute(async (m) => this.muteAsyncProcessor.runSafe(() => this.onSetMute(m)));
    }

    private async onSetPower(power: Power) : Promise<void> {
        logger.log(`[RadioController] Setting power: ${this.state.power} -> ${power}`);
        this.state.power = power;
        if(this.state.power == "idle") {
            this.settingsPort.save({
                mode: this.state.mode,
                volume: this.state.volume,
                preset: this.state.preset
            });
            await this.audioPort.stop();
            this.state.nowPlaying = {};
            this.displayService.stopLoading();
            this.temperatureMonitor.stop();
            if(this.state.debugMode) {
                this.debugModeController.exit();
            }
            this.outputPort.idle();
            this.displayPort.setPower(false);
        }else {
            this.displayPort.setPower(true);
            await this.onSetMode(this.state.mode, true);
            await this.onSetVolume(this.state.volume);
            this.temperatureMonitor.start();
        }
    }

    private async onSetMode(mode: Mode, force: boolean = false): Promise<void> {
        if(mode == this.state.mode && !force) {
            return;
        }
        logger.log(`[RadioController] Setting mode: ${this.state.mode} -> ${mode}${force ? " (forced)" : ""}`);
        this.pairingManager.clear();
        this.state.mode = mode;
        this.state.pairing = false;
        this.state.connected = false;
        this.state.nowPlaying = {};
        this.displayService.stopLoading();

        if(isPresetMode(this.state.mode) && this.presetPort.getNumPresets(this.state.mode) <= this.state.preset) {
            this.state.preset = 0;
        }

        this.outputPort.setMode(this.state.mode);
        this.outputPort.setPairingState(false);

        if(isPresetMode(this.state.mode)) {
            this.outputPort.setPresetState(this.state.preset);
        }else {
            this.outputPort.idlePresetState();
        }

        this.displayService.showModeTransient(this.state.mode);
        this.displayService.refresh();

        await this.audioPort.playMode(this.state.mode, this.state.preset);
    }

    private async onSetPreset(idx: number): Promise<void> {
        if( !isPresetMode(this.state.mode)) {
            return;
        }
        if(this.state.preset == idx) {
            return;
        }
        logger.log(`[RadioController] Setting preset: ${this.state.preset} -> ${idx}`);
        this.state.preset = idx;
        this.state.nowPlaying = {};
        this.displayService.stopLoading();
        this.outputPort.setPresetState(idx);
        this.displayService.refresh();

        await this.audioPort.playMode(this.state.mode, this.state.preset);
    }

    private async onSetVolume(vol: number): Promise<void> {
        const newVolume = clamp(0, VOLUME_MAX, vol);
        const changed = newVolume != this.state.volume;
        logger.log(`[RadioController] Setting volume: ${this.state.volume} -> ${newVolume}`);
        this.state.volume = newVolume;

        let unmuted = false;
        if(this.state.muted) {
            this.state.muted = false;
            unmuted = true;
            // Restore the persistent (non-muted) content first, so that once
            // the transient volume bar below expires, the display reverts to
            // it rather than to the stale "MUTED" screen.
            this.displayService.refresh();
        }
        if(changed || unmuted) {
            this.displayService.showVolumeTransient(VOLUME_DISPLAY_DURATION_MS);
        }
        await this.audioPort.setVolume(this.state.volume);
    }

    private async onSetMute(muted: boolean): Promise<void> {
        if(this.state.muted == muted) {
            return;
        }
        logger.log(`[RadioController] Setting mute: ${muted}`);
        this.state.muted = muted;
        this.displayService.refresh();
        await this.audioPort.setVolume(this.state.muted ? 0 : this.state.volume);
    }

    private async onEnablePairing(): Promise<void> {
        if(this.state.mode != "bluetooth") {
            return;
        }
        logger.log("[RadioController] Enabling Bluetooth pairing");
        this.pairingManager.enable();
        await this.audioPort.enablePairing();
    }

    private nextMode(): Mode {
        const idx = MODES.indexOf(this.state.mode);
        return MODES[(idx + 1) % MODES.length]!;
    }

    private nextPreset(): number {
        const numPresets = this.presetPort.getNumPresets("internet_radio");
        if(numPresets <= 0) {
            return this.state.preset;
        }
        return wrap(0, numPresets - 1, this.state.preset, 1);
    }
}
