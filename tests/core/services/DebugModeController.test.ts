import { DebugModeController } from '../../../src/core/services/DebugModeController';
import { MaxTemperatureTracker } from '../../../src/core/services/MaxTemperatureTracker';

describe('DebugModeController', () => {

    let systemInfoPort: any;
    let displayService: any;
    let state: any;
    let maxTemperatureTracker: MaxTemperatureTracker;
    let controller: DebugModeController;

    const debugInfo = {
        cpuTempC: 45,
        cpuFreqMhz: 1500,
        throttled: { underVoltage: false, frequencyCapped: false, throttled: false, softTempLimit: false },
        throttledSinceBoot: { underVoltage: false, frequencyCapped: false, throttled: false, softTempLimit: false },
        uptimeSeconds: 3661,
        memory: { totalMb: 974, usedMb: 300, freeMb: 674 },
        loadAverage: [0.1, 0.2, 0.3] as [number, number, number],
        disk: { totalMb: 30000, usedMb: 4000, freeMb: 26000 },
        wifi: { ssid: "Test", signalPercent: 80, dbm: -55, ip: "1.2.3.4" },
        audioDeviceDetected: true,
        warningThresholdC: 55
    };

    beforeEach(() => {
        systemInfoPort = {
            getDebugInfo: jest.fn().mockResolvedValue(debugInfo)
        };
        displayService = {
            refresh: jest.fn()
        };
        state = { debugMode: false, mode: 'internet_radio' };
        maxTemperatureTracker = new MaxTemperatureTracker();
        controller = new DebugModeController(state, systemInfoPort, maxTemperatureTracker);
        controller.setDisplayService(displayService);
    });

    afterEach(() => {
        controller.exit();
        jest.useRealTimers();
    });

    test('getDisplayLines() shows a loading placeholder before any info has arrived', () => {
        expect(controller.getDisplayLines()).toEqual(["Debug", "Loading...", undefined]);
    });

    test('enter() sets debugMode, fetches info, and refreshes the display', async () => {
        controller.enter();
        await Promise.resolve();

        expect(state.debugMode).toBe(true);
        expect(systemInfoPort.getDebugInfo).toHaveBeenCalled();
        expect(displayService.refresh).toHaveBeenCalled();
        expect(controller.getDisplayLines()).toEqual(["CPU Temp", "45.0C  1500MHz", undefined]);
    });

    test('exit() clears debugMode and refreshes the display', async () => {
        controller.enter();
        await Promise.resolve();
        displayService.refresh.mockClear();

        controller.exit();

        expect(state.debugMode).toBe(false);
        expect(displayService.refresh).toHaveBeenCalled();
    });

    test('page() cycles through debug pages and wraps around', async () => {
        controller.enter();
        await Promise.resolve();

        controller.page(1);
        expect(controller.getDisplayLines()).toEqual(["Throttle: OK", "Since boot: OK", undefined]);

        controller.page(-1);
        expect(controller.getDisplayLines()).toEqual(["CPU Temp", "45.0C  1500MHz", undefined]);

        controller.page(-1);
        expect(controller.getDisplayLines()[0]).toBe("Max Temp");
    });

    test('maxtemp page shows the recorded max temperature, time, and mode', async () => {
        maxTemperatureTracker.record(60, 'bluetooth');
        controller.enter();
        await Promise.resolve();

        for (let i = 0; i < 7; i++) {
            controller.page(1);
        }

        const [line1, line2] = controller.getDisplayLines();
        expect(line1).toBe("Max Temp");
        expect(line2).toMatch(/^60\.0C \d{2}:\d{2} BT$/);
    });

    test('periodically refreshes debug info while active', async () => {
        jest.useFakeTimers();
        controller.enter();
        await Promise.resolve();

        systemInfoPort.getDebugInfo.mockResolvedValue({ ...debugInfo, cpuTempC: 70 });
        jest.advanceTimersByTime(3000);
        await Promise.resolve();

        expect(controller.getDisplayLines()).toEqual(["CPU Temp", "70.0C  1500MHz", undefined]);
    });

    test('stops refreshing once exited', async () => {
        jest.useFakeTimers();
        controller.enter();
        await Promise.resolve();
        controller.exit();

        systemInfoPort.getDebugInfo.mockClear();
        jest.advanceTimersByTime(3000);
        await Promise.resolve();

        expect(systemInfoPort.getDebugInfo).not.toHaveBeenCalled();
    });

    test('flags an exclamation when throttled or under-voltage on the temp page', async () => {
        systemInfoPort.getDebugInfo.mockResolvedValue({
            ...debugInfo,
            throttled: { ...debugInfo.throttled, throttled: true }
        });
        controller.enter();
        await Promise.resolve();

        expect(controller.getDisplayLines()[0]).toBe("CPU Temp!");
    });
});
