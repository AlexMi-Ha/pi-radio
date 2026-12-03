// Shared by both LCD adapters (I2cLcdDisplayPort, AipI2cLcdDisplayPort) so the
// marquee timing/formatting lives in one place. Pure function - callers own
// the timer and just pass an ever-incrementing tick count.
//
// A full loop: hold at the start (readable), scroll through the text, hold
// at the end (readable) once the tail is fully shown, then scroll a short
// run of blank columns through before the text's start scrolls back in -
// snapping straight back to the start reads as a glitch, and a scroll with
// no pauses is too fast to read either end of a long line.
export interface ScrollWindowOptions {
    lineWidth?: number;
    gapWidth?: number;
    holdTicks?: number;
}

const DEFAULT_LINE_WIDTH = 16;
const DEFAULT_GAP_WIDTH = 5;
const DEFAULT_HOLD_TICKS = 4;

export function scrolledWindow(text: string, tick: number, options: ScrollWindowOptions = {}): string {
    const lineWidth = options.lineWidth ?? DEFAULT_LINE_WIDTH;
    const gapWidth = options.gapWidth ?? DEFAULT_GAP_WIDTH;
    const holdTicks = options.holdTicks ?? DEFAULT_HOLD_TICKS;

    if (text.length <= lineWidth) {
        return text;
    }

    // Raw (hold-free) offsets run 0 (text start) .. scrollSteps (text end,
    // tail fully visible) while the text itself slides left, then continue
    // through loopSteps more ticks while the gap - and the next, identical
    // repetition's start - slide into view, after which the cycle repeats.
    const scrollSteps = text.length - lineWidth;
    const loopSteps = lineWidth + gapWidth;
    const cycleLength = holdTicks + scrollSteps + holdTicks + loopSteps;

    const t = tick % cycleLength;

    let offset: number;
    if (t < holdTicks) {
        offset = 0;
    } else if (t < holdTicks + scrollSteps) {
        offset = t - holdTicks;
    } else if (t < holdTicks + scrollSteps + holdTicks) {
        offset = scrollSteps;
    } else {
        offset = scrollSteps + (t - (holdTicks + scrollSteps + holdTicks));
    }

    const looped = text + " ".repeat(gapWidth) + text;
    return looped.slice(offset, offset + lineWidth);
}
