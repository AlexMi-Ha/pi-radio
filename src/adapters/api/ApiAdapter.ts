import express from "express";
import http from "http";
import path from "path";
import { Power, PresetMode ,Mode, State, isPresetMode, _presetModes } from "../../core/models/State";
import { ApiPort } from "../../core/ports/ApiPort";
import { Preset } from "../../core/models/Preset";
import { PresetPort } from "../../core/ports/PresetPort";
import { SystemInfoPort } from "../../core/ports/SystemInfoPort";
import { logger } from "../../core/util/Logger";

export class ApiAdapter implements ApiPort {

    private app;
    private server?: http.Server;
    private port: number;
    private presetPort : PresetPort;
    private systemInfoPort: SystemInfoPort;

    private callbacks: {
        setPower?: (state: Power) => Promise<void>,
        setMode?: (mode: Mode) => Promise<void>,
        setVolume?: (vol: number) => Promise<void>,
        setMute?: (muted: boolean) => Promise<void>,
        setPreset?: (idx: number) => Promise<void>
        getState? : () => State
    } = {};

    onSetPower(callback: (state: Power) => Promise<void>): void {
        this.callbacks.setPower = callback;
    }
    onSetMode(callback: (mode: Mode) => Promise<void>): void {
        this.callbacks.setMode = callback;
    }
    onSetVolume(callback: (vol: number) => Promise<void>): void {
        this.callbacks.setVolume = callback;
    }
    onSetMute(callback: (muted: boolean) => Promise<void>): void {
        this.callbacks.setMute = callback;
    }
    onSetPreset(callback: (idx: number) => Promise<void>): void {
        this.callbacks.setPreset = callback;
    }
    onGetState(callback: () => State): void {
        this.callbacks.getState = callback;
    }

    constructor(presetPort : PresetPort, systemInfoPort: SystemInfoPort, port: number) {
        this.presetPort = presetPort;
        this.systemInfoPort = systemInfoPort;
        this.port = port;
        this.app = express();
        this.app.use(express.json());
        this.app.use((req, res, next) => {
            logger.log(`[Api] ${req.method} ${req.originalUrl}`);
            next();
        });
        this.setupApiRoutes();
        this.setupWebRoutes();
    }

    private setupWebRoutes() {
        const projectRoot = path.resolve(__dirname, "../..");

        this.app.use('/public', express.static(path.join(projectRoot, 'web', 'public')))

        this.app.get('/', (req,res) => {
            res.sendFile(path.join(projectRoot, 'web', 'index.html'))
        });
    }

    private setupApiRoutes() {
        this.app.get('/api/state', (req, res) => {
            if(!this.callbacks.getState) {
                res.statusCode = 501;
                res.send('getState callback not implemented');
                return;
            }
            const state = this.callbacks.getState?.();
            res.json(state);
        });

        this.app.get('/api/debug', async (req, res) => {
            try {
                res.json(await this.systemInfoPort.getDebugInfo());
            } catch (err) {
                logger.error('[Api] getDebugInfo failed:', err);
                res.statusCode = 500;
                res.send('Failed to read debug info');
            }
        });

        this.app.post('/api/power', async (req, res) => {
            if(!this.callbacks.setPower) {
                res.statusCode = 501;
                res.send('setPower callback not implemented');
                return;
            }
            const {power} = req.body;
            try {
                await this.callbacks.setPower(power);
            } catch(err) {
                logger.error(`[Api] setPower(${power}) failed:`, err);
                res.statusCode = 500;
                res.send('Failed to set power');
                return;
            }

            res.json(this.callbacks.getState?.());
        });

        this.app.post('/api/mode', async (req, res) => {
            if(!this.callbacks.setMode) {
                res.statusCode = 501;
                res.send('setMode callback not implemented');
                return;
            }
            const {mode} = req.body;
            try {
                await this.callbacks.setMode(mode);
            } catch(err) {
                logger.error(`[Api] setMode(${mode}) failed:`, err);
                res.statusCode = 500;
                res.send('Failed to set mode');
                return;
            }

            res.json(this.callbacks.getState?.());
        });

        this.app.post('/api/volume', async (req,res) => {
            if(!this.callbacks.setVolume) {
                res.statusCode = 501;
                res.send('setVolume callback not implemented');
                return;
            }
            const {volume} = req.body;
            try {
                await this.callbacks.setVolume(volume);
            } catch(err) {
                logger.error(`[Api] setVolume(${volume}) failed:`, err);
                res.statusCode = 500;
                res.send('Failed to set volume');
                return;
            }

            res.json(this.callbacks.getState?.());
        });

        this.app.post('/api/mute', async (req,res) => {
            if(!this.callbacks.setMute) {
                res.statusCode = 501;
                res.send('setMute callback not implemented');
                return;
            }
            const {muted} = req.body;
            try {
                await this.callbacks.setMute(muted);
            } catch(err) {
                logger.error(`[Api] setMute(${muted}) failed:`, err);
                res.statusCode = 500;
                res.send('Failed to set mute');
                return;
            }

            res.json(this.callbacks.getState?.());
        });

        this.app.post('/api/preset', async (req,res) => {
            if(!this.callbacks.setPreset) {
                res.statusCode = 501;
                res.send('setPreset callback not implemented');
                return;
            }
            const {preset} = req.body;
            try {
                await this.callbacks.setPreset(preset);
            } catch(err) {
                logger.error(`[Api] setPreset(${preset}) failed:`, err);
                res.statusCode = 500;
                res.send('Failed to set preset');
                return;
            }

            res.json(this.callbacks.getState?.());
        });

        this.app.get('/api/preset', (req, res) => {
            const presets: Record<string, Preset[]> = {};
            for(const presetMode of _presetModes) {
                presets[presetMode] = this.presetPort.getAllPresets(presetMode);
            }
            res.json(presets);
        });
        this.app.get('/api/preset/:mode', (req, res) => {
            const mode = req.params.mode;
            if(!isPresetMode(mode)) {
                res.statusCode = 400;
                res.send("Unknown radio mode for presets");
                return;
            }
            res.json(this.getPresetsOfMode(mode));
        });

        this.app.get('/api/preset/:mode/:presetId', (req, res) => {
            const mode = req.params.mode;
            if(!isPresetMode(mode)) {
                res.statusCode = 400;
                res.send("Unknown radio mode for presets");
                return;
            }
            const presets = this.getPresetsOfMode(mode);
            const presetId = this.parsePresetId(req.params.presetId, presets.length);
            if(presetId === undefined) {
                res.statusCode = 400;
                res.send("Invalid presetId");
                return;
            }

            res.json(presets[presetId]);
        });

        this.app.post('/api/preset/:mode/:presetId', (req, res) => {
            const mode = req.params.mode;
            const {value, name} = req.body;
            if(!isPresetMode(mode)) {
                res.statusCode = 400;
                res.send("Unknown radio mode for presets");
                return;
            }
            const presets = this.getPresetsOfMode(mode);
            const presetId = this.parsePresetId(req.params.presetId, presets.length);
            if(presetId === undefined) {
                res.statusCode = 400;
                res.send("Invalid presetId");
                return;
            }

            if(value !== undefined) {
                this.presetPort.setValueForPreset(mode, presetId, value);
            }
            if(name !== undefined) {
                this.presetPort.setNameForPreset(mode, presetId, name);
            }
            res.json(this.getPresetsOfMode(mode)[presetId]);
        });
    }

    public start() {
        this.server = this.app.listen(this.port, () => {
            logger.log(`[Api] API server running on http://localhost:${this.port}`)
        });
    }

    public stop(): void {
        this.server?.close();
    }

    private getPresetsOfMode(mode: PresetMode): Preset[] {
        return this.presetPort.getAllPresets(mode);
    }

    private parsePresetId(raw: string, numPresets: number): number | undefined {
        const presetId = Number.parseInt(raw, 10);
        if(Number.isNaN(presetId) || presetId < 0 || presetId >= numPresets) {
            return undefined;
        }
        return presetId;
    }
}
