import { DisplayLines } from "../models/DisplayLines";

// Shared contract between DisplayService and DebugModeController so neither
// has to import the other's class - DisplayService only needs something that
// can produce debug display lines, not a DebugModeController specifically.
export interface DebugDisplaySource {
    getDisplayLines(): DisplayLines;
}
