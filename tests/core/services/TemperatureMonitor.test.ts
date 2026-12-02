import { TemperatureMonitor } from '../../../src/core/services/TemperatureMonitor';

describe('TemperatureMonitor', () => {

    let systemInfoPort: any;
    let displayPort: any;
    let state: any;
    let monitor: TemperatureMonitor;

    beforeEach(() => {
        jest.useFakeTimers();
        systemInfoPort = {
            getCpuTempC: jest.fn().mockResolvedValue(45)
        };
        displayPort = {
            showTransient: jest.fn()
        };
        state = { debugMode: false };
        monitor = new TemperatureMonitor(state, systemInfoPort, displayPort, 55);
    });

    afterEach(() => {
        monitor.stop();
        jest.useRealTimers();
    });

    test('flashes a warning banner when CPU temperature crosses the threshold', async () => {
        systemInfoPort.getCpuTempC.mockResolvedValue(60);
        monitor.start();

        jest.advanceTimersByTime(15000);
        await Promise.resolve();
        await Promise.resolve();

        expect(displayPort.showTransient).toHaveBeenCalledWith("Warning", "Case warm 60C", 4000);
    });

    test('does not flash a warning banner below the threshold', async () => {
        systemInfoPort.getCpuTempC.mockResolvedValue(40);
        monitor.start();

        jest.advanceTimersByTime(15000);
        await Promise.resolve();
        await Promise.resolve();

        expect(displayPort.showTransient).not.toHaveBeenCalled();
    });

    test('does not check temperature while in debug mode', async () => {
        state.debugMode = true;
        systemInfoPort.getCpuTempC.mockResolvedValue(60);
        monitor.start();

        jest.advanceTimersByTime(15000);
        await Promise.resolve();

        expect(systemInfoPort.getCpuTempC).not.toHaveBeenCalled();
    });

    test('stop() clears the interval so no further checks occur', async () => {
        systemInfoPort.getCpuTempC.mockResolvedValue(60);
        monitor.start();
        monitor.stop();

        jest.advanceTimersByTime(30000);
        await Promise.resolve();

        expect(systemInfoPort.getCpuTempC).not.toHaveBeenCalled();
    });

    test('start() is idempotent (does not create a second interval)', async () => {
        systemInfoPort.getCpuTempC.mockResolvedValue(60);
        monitor.start();
        monitor.start();

        jest.advanceTimersByTime(15000);
        await Promise.resolve();
        await Promise.resolve();

        expect(systemInfoPort.getCpuTempC).toHaveBeenCalledTimes(1);
    });
});
