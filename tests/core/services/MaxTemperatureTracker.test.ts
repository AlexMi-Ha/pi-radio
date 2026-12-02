import { MaxTemperatureTracker } from '../../../src/core/services/MaxTemperatureTracker';

describe('MaxTemperatureTracker', () => {

    test('get() returns undefined before any reading is recorded', () => {
        const tracker = new MaxTemperatureTracker();
        expect(tracker.get()).toBeUndefined();
    });

    test('records the first reading', () => {
        const tracker = new MaxTemperatureTracker();
        tracker.record(40, 'internet_radio');

        const reading = tracker.get();
        expect(reading?.tempC).toBe(40);
        expect(reading?.mode).toBe('internet_radio');
        expect(reading?.reachedAt).toBeInstanceOf(Date);
    });

    test('keeps the higher reading when a lower temperature follows', () => {
        const tracker = new MaxTemperatureTracker();
        tracker.record(60, 'internet_radio');
        tracker.record(50, 'bluetooth');

        const reading = tracker.get();
        expect(reading?.tempC).toBe(60);
        expect(reading?.mode).toBe('internet_radio');
    });

    test('replaces the reading when a higher temperature follows', () => {
        const tracker = new MaxTemperatureTracker();
        tracker.record(50, 'internet_radio');
        tracker.record(60, 'bluetooth');

        const reading = tracker.get();
        expect(reading?.tempC).toBe(60);
        expect(reading?.mode).toBe('bluetooth');
    });
});
