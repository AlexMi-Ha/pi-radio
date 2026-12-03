import { State } from "../models/State";
import { OutputPort } from "../ports/OutputPort";
import { logger } from "../util/Logger";
import { DisplayService } from "./DisplayService";

// Bonding/A2DP-connection isn't guaranteed to ever complete (e.g. a phone
// backs out mid-pairing, or BlueZ never reports Device1.Connected) - without
// a fallback the "Pairing" display would otherwise blink forever.
const PAIRING_TIMEOUT_MS = 2 * 60 * 1000;

export class PairingManager {

    private pairingTimeoutHandle: ReturnType<typeof setTimeout> | undefined;

    constructor(
        private state: State,
        private outputPort: OutputPort,
        private displayService: DisplayService
    ) {}

    enable(): void {
        this.clear();
        this.state.pairing = true;
        this.outputPort.setPairingState(true);
        this.displayService.refresh();
        this.pairingTimeoutHandle = setTimeout(() => {
            if(!this.state.pairing) {
                return;
            }
            logger.log("[PairingManager] Pairing timed out, reverting to Not Paired");
            this.state.pairing = false;
            this.outputPort.setPairingState(false);
            this.displayService.refresh();
        }, PAIRING_TIMEOUT_MS);
        // Doesn't represent real app work pending - never keep the process (or a
        // test's Jest worker) alive just to wait this out.
        this.pairingTimeoutHandle.unref?.();
    }

    clear(): void {
        if(this.pairingTimeoutHandle) {
            clearTimeout(this.pairingTimeoutHandle);
            this.pairingTimeoutHandle = undefined;
        }
    }
}
