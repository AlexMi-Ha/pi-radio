// Shared contract between DisplayService and DebugModeController so neither
// has to import the other's class - DisplayService only needs something that
// can produce debug display lines, not a DebugModeController specifically.
export type DisplayLines = [string, string | undefined, { blink?: boolean } | undefined];

export interface DebugDisplaySource {
    getDisplayLines(): DisplayLines;
}
