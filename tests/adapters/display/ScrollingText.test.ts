import { scrolledWindow } from '../../../src/adapters/display/ScrollingText';

describe('scrolledWindow', () => {

    const opts = { lineWidth: 16, gapWidth: 5, holdTicks: 4 };
    // 25 chars (A..Y) - lineWidth(16) = 9 scroll steps, exact and easy to index.
    const text = "ABCDEFGHIJKLMNOPQRSTUVWXY";
    const scrollSteps = text.length - opts.lineWidth; // 9

    test('returns short text unchanged, with no scrolling', () => {
        expect(scrolledWindow("Short", 0, opts)).toBe("Short");
        expect(scrolledWindow("Short", 100, opts)).toBe("Short");
    });

    test('holds on the start of the text for holdTicks ticks', () => {
        for (let t = 0; t < opts.holdTicks; t++) {
            expect(scrolledWindow(text, t, opts)).toBe(text.slice(0, 16));
        }
    });

    test('scrolls through the text after the start hold', () => {
        expect(scrolledWindow(text, opts.holdTicks + 1, opts)).toBe(text.slice(1, 17));
        expect(scrolledWindow(text, opts.holdTicks + 2, opts)).toBe(text.slice(2, 18));
    });

    test('holds on the end of the text (tail fully visible) for holdTicks ticks', () => {
        const endWindow = text.slice(scrollSteps, scrollSteps + 16);
        const endHoldStart = opts.holdTicks + scrollSteps;
        for (let t = endHoldStart; t < endHoldStart + opts.holdTicks; t++) {
            expect(scrolledWindow(text, t, opts)).toBe(endWindow);
        }
    });

    test('scrolls a blank gap of gapWidth columns through before looping', () => {
        const endHoldStart = opts.holdTicks + scrollSteps;
        const afterEndHold = scrolledWindow(text, endHoldStart + opts.holdTicks + 1, opts);
        // The tail is sliding off the left while blanks enter from the right.
        expect(afterEndHold.endsWith(" ")).toBe(true);
        expect(afterEndHold.startsWith(text.charAt(scrollSteps + 1))).toBe(true);
    });

    test('loops seamlessly back to the start window after a full cycle', () => {
        const loopSteps = opts.lineWidth + opts.gapWidth;
        const cycleLength = opts.holdTicks + scrollSteps + opts.holdTicks + loopSteps;

        expect(scrolledWindow(text, cycleLength, opts)).toBe(scrolledWindow(text, 0, opts));
        expect(scrolledWindow(text, cycleLength + 2, opts)).toBe(scrolledWindow(text, 2, opts));
    });

    test('different texts scroll independently given the same tick', () => {
        const short = "Short line";
        expect(scrolledWindow(short, 10, opts)).toBe(short);
        expect(scrolledWindow(text, 10, opts)).not.toBe(text);
    });
});
