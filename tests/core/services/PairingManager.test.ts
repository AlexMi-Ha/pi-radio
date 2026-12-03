import { PairingManager } from '../../../src/core/services/PairingManager';

describe('PairingManager', () => {

    let outputPort: any;
    let displayService: any;
    let state: any;
    let manager: PairingManager;

    beforeEach(() => {
        outputPort = {
            setPairingState: jest.fn()
        };
        displayService = {
            refresh: jest.fn()
        };
        state = { pairing: false };
        manager = new PairingManager(state, outputPort, displayService);
    });

    afterEach(() => {
        manager.clear();
        jest.useRealTimers();
    });

    test('enable() marks pairing active and refreshes the display', () => {
        manager.enable();

        expect(state.pairing).toBe(true);
        expect(outputPort.setPairingState).toHaveBeenCalledWith(true);
        expect(displayService.refresh).toHaveBeenCalled();
    });

    test('reverts to not-paired on its own if no device ever connects', () => {
        jest.useFakeTimers();
        manager.enable();

        jest.runAllTimers();

        expect(state.pairing).toBe(false);
        expect(outputPort.setPairingState).toHaveBeenCalledWith(false);
    });

    test('does not keep the process alive waiting for the timeout to fire', () => {
        manager.enable();
        // @ts-ignore - internal field, only way to assert unref() took effect
        const handle = (manager as any).pairingTimeoutHandle;
        expect(handle.hasRef?.()).toBe(false);
    });

    test('clear() cancels the timeout so it never reverts', () => {
        jest.useFakeTimers();
        manager.enable();
        manager.clear();

        jest.runAllTimers();

        expect(state.pairing).toBe(true);
        expect(outputPort.setPairingState).not.toHaveBeenCalledWith(false);
    });

    test('does not revert if pairing was already cleared by other means before the timeout fires', () => {
        jest.useFakeTimers();
        manager.enable();
        state.pairing = false;
        outputPort.setPairingState.mockClear();

        jest.runAllTimers();

        expect(outputPort.setPairingState).not.toHaveBeenCalled();
    });
});
