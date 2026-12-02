import { DisplayService } from '../../../src/core/services/DisplayService';

describe('DisplayService', () => {

    let displayPort: any;
    let presetPort: any;
    let debugModeController: any;
    let state: any;
    let service: DisplayService;

    beforeEach(() => {
        displayPort = {
            showLines: jest.fn(),
            showTransient: jest.fn()
        };
        presetPort = {
            getNameByPreset: jest.fn().mockReturnValue(''),
            getValueByPreset: jest.fn().mockReturnValue('http://example.com/station')
        };
        debugModeController = {
            getDisplayLines: jest.fn().mockReturnValue(["Debug", "Loading...", undefined])
        };
        state = {
            power: "power",
            mode: "internet_radio",
            preset: 1,
            volume: 50,
            pairing: false,
            connected: false,
            muted: false,
            debugMode: false,
            nowPlaying: {}
        };
        service = new DisplayService(state, displayPort, presetPort, debugModeController, 96);
    });

    afterEach(() => {
        service.stopLoading();
        jest.useRealTimers();
    });

    test('refresh() shows the current station and now-playing title', () => {
        state.nowPlaying = { title: "Some Song" };
        service.refresh();

        expect(displayPort.showLines).toHaveBeenCalledWith('http://example.com/station', 'Some Song');
    });

    test('refresh() shows MUTED (blinking) when muted, regardless of other content', () => {
        state.muted = true;
        service.refresh();

        expect(displayPort.showLines).toHaveBeenCalledWith('http://example.com/station', 'MUTED', { blink: true });
    });

    test('refresh() delegates to debugModeController while in debug mode', () => {
        state.debugMode = true;
        service.refresh();

        expect(debugModeController.getDisplayLines).toHaveBeenCalled();
        expect(displayPort.showLines).toHaveBeenCalledWith('Debug', 'Loading...');
    });

    test('refresh() shows bluetooth pairing/connected/not-paired states', () => {
        state.mode = "bluetooth";

        state.pairing = true;
        service.refresh();
        expect(displayPort.showLines).toHaveBeenLastCalledWith('Pairing', undefined, { blink: true });

        state.pairing = false;
        state.connected = true;
        service.refresh();
        expect(displayPort.showLines).toHaveBeenLastCalledWith('Paired', undefined);

        state.connected = false;
        service.refresh();
        expect(displayPort.showLines).toHaveBeenLastCalledWith('Bluetooth', 'Not Paired');
    });

    test('showVolumeTransient() renders a proportional bar', () => {
        state.volume = 48;
        service.showVolumeTransient(5000);

        expect(displayPort.showTransient).toHaveBeenCalledWith("Volume", "\xFF".repeat(8) + " ".repeat(8), 5000);
    });

    test('showModeTransient() shows a human-readable mode label', () => {
        service.showModeTransient("bluetooth");
        expect(displayPort.showTransient).toHaveBeenCalledWith("Bluetooth");

        service.showModeTransient("internet_radio");
        expect(displayPort.showTransient).toHaveBeenCalledWith("Internet Radio");
    });

    test('startLoading() animates the bar on line 2 while loading, and stopLoading() halts it', () => {
        jest.useFakeTimers();
        state.nowPlaying = { loading: true };
        service.startLoading();
        service.refresh();

        const [, firstLine2] = displayPort.showLines.mock.calls[displayPort.showLines.mock.calls.length - 1];
        expect(firstLine2).toMatch(/^[ ]*\xFF{4}[ ]*$/);

        jest.advanceTimersByTime(150);
        const [, secondLine2] = displayPort.showLines.mock.calls[displayPort.showLines.mock.calls.length - 1];
        expect(secondLine2).not.toEqual(firstLine2);

        service.stopLoading();
        displayPort.showLines.mockClear();
        jest.advanceTimersByTime(1000);
        expect(displayPort.showLines).not.toHaveBeenCalled();
    });

    test('startLoading() is idempotent (does not create a second interval)', () => {
        jest.useFakeTimers();
        state.nowPlaying = { loading: true };
        service.startLoading();
        service.startLoading();
        displayPort.showLines.mockClear();

        jest.advanceTimersByTime(150);

        expect(displayPort.showLines).toHaveBeenCalledTimes(1);
    });
});
