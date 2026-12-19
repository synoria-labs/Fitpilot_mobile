import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type PermissionStatus = { platform: 'health_connect'; granted: string[]; missing: string[] };

const GRANTED_STATUS: PermissionStatus = {
  platform: 'health_connect',
  granted: ['android.permission.health.READ_STEPS'],
  missing: [],
};

const EMPTY_STATUS: PermissionStatus = {
  platform: 'health_connect',
  granted: [],
  missing: ['android.permission.health.READ_STEPS'],
};

const mocks = vi.hoisted(() => ({
  requestPermissions: vi.fn(),
  getGrantedPermissions: vi.fn(),
  isAvailable: vi.fn(),
  syncRange: vi.fn(),
  post: vi.fn(),
  listeners: new Set<(state: string) => void>(),
  remove: vi.fn(),
}));

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: {
    currentState: 'active',
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mocks.listeners.add(listener);
      return { remove: mocks.remove };
    },
  },
}));

vi.mock('../../modules/fitpilot-health', () => ({
  default: {
    requestPermissions: mocks.requestPermissions,
    getGrantedPermissions: mocks.getGrantedPermissions,
    isAvailable: mocks.isAvailable,
    syncRange: mocks.syncRange,
  },
}));

vi.mock('./api', () => ({
  nutritionClient: { get: vi.fn(), post: mocks.post, patch: vi.fn() },
}));

// Lo que devuelve el binario Android 1.2.1 al registrar su vigilante fuera del hilo
// principal, ya con el diálogo de Health Connect abierto.
const ADD_OBSERVER_REJECTION = new Error(
  "Call to function 'FitpilotHealth.requestPermissions' has been rejected.\n" +
    '→ Caused by: java.lang.IllegalStateException: Method addObserver must be called on the main thread',
);

import { connectedHealthService } from './connectedHealth';

const emitAppState = (state: string) => {
  mocks.listeners.forEach((listener) => listener(state));
};

describe('connectedHealthService.requestPermissions recovery (Android)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.requestPermissions.mockReset();
    mocks.getGrantedPermissions.mockReset();
    mocks.listeners.clear();
    mocks.remove.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves with the native status when the dialog result comes back normally', async () => {
    mocks.requestPermissions.mockResolvedValueOnce(GRANTED_STATUS);

    await expect(connectedHealthService.requestPermissions()).resolves.toEqual(GRANTED_STATUS);
    expect(mocks.getGrantedPermissions).not.toHaveBeenCalled();
    expect(mocks.remove).toHaveBeenCalled();
  });

  it('recovers by re-querying the system when the native promise never settles after granting', async () => {
    // El resultado del activity result se pierde (Activity recreada con el diálogo abierto):
    // la promesa nativa nunca resuelve, pero el usuario sí concedió los permisos.
    mocks.requestPermissions.mockReturnValueOnce(new Promise(() => undefined));
    mocks.getGrantedPermissions.mockResolvedValueOnce(GRANTED_STATUS);

    const pending = connectedHealthService.requestPermissions();
    emitAppState('active');
    await vi.advanceTimersByTimeAsync(1_600);

    await expect(pending).resolves.toEqual(GRANTED_STATUS);
    expect(mocks.remove).toHaveBeenCalled();
  });

  it('does not settle from a foreground recheck that still shows no grants', async () => {
    mocks.requestPermissions.mockReturnValueOnce(new Promise(() => undefined));
    mocks.getGrantedPermissions.mockResolvedValueOnce(EMPTY_STATUS).mockResolvedValueOnce(EMPTY_STATUS);

    let settled = false;
    const pending = connectedHealthService.requestPermissions().then((status) => {
      settled = true;
      return status;
    });

    emitAppState('active');
    await vi.advanceTimersByTimeAsync(1_600);
    expect(settled).toBe(false);

    // El timeout final resuelve con el estado fresco del sistema en vez de colgar la UI.
    await vi.advanceTimersByTimeAsync(120_000);
    await expect(pending).resolves.toEqual(EMPTY_STATUS);
    expect(settled).toBe(true);
  });

  it('propagates a native rejection instead of masking it', async () => {
    mocks.requestPermissions.mockRejectedValueOnce(new Error('native boom'));

    await expect(connectedHealthService.requestPermissions()).rejects.toThrow('native boom');
  });

  describe('when the 1.2.1 binary rejects after opening the dialog (addObserver off main thread)', () => {
    it('waits for the user to come back and resolves with what they granted', async () => {
      mocks.requestPermissions.mockRejectedValueOnce(ADD_OBSERVER_REJECTION);
      mocks.getGrantedPermissions.mockResolvedValueOnce(GRANTED_STATUS);

      const pending = connectedHealthService.requestPermissions();
      await vi.advanceTimersByTimeAsync(0);
      emitAppState('background');
      // El usuario tarda en el diálogo: el aviso de "no apareció" no debe dispararse.
      await vi.advanceTimersByTimeAsync(10_000);
      expect(mocks.getGrantedPermissions).not.toHaveBeenCalled();

      emitAppState('active');
      await vi.advanceTimersByTimeAsync(1_600);

      await expect(pending).resolves.toEqual(GRANTED_STATUS);
      expect(mocks.remove).toHaveBeenCalled();
    });

    it('resolves right away with no grants when the user denies, instead of hanging 120 s', async () => {
      mocks.requestPermissions.mockRejectedValueOnce(ADD_OBSERVER_REJECTION);
      mocks.getGrantedPermissions.mockResolvedValueOnce(EMPTY_STATUS);

      const pending = connectedHealthService.requestPermissions();
      emitAppState('background');
      await vi.advanceTimersByTimeAsync(0);
      emitAppState('active');
      await vi.advanceTimersByTimeAsync(1_600);

      await expect(pending).resolves.toEqual(EMPTY_STATUS);
    });

    it('asks the system after a short wait if the dialog never took the app to the background', async () => {
      mocks.requestPermissions.mockRejectedValueOnce(ADD_OBSERVER_REJECTION);
      mocks.getGrantedPermissions.mockResolvedValueOnce(EMPTY_STATUS);

      let settled = false;
      const pending = connectedHealthService.requestPermissions().then((status) => {
        settled = true;
        return status;
      });

      await vi.advanceTimersByTimeAsync(2_000);
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(1_500);
      await expect(pending).resolves.toEqual(EMPTY_STATUS);
    });
  });
});

describe('connectedHealthService.sync explicit authorization (Android)', () => {
  const SYNC_PAYLOAD = {
    platform: 'health_connect',
    from_at: '2026-11-20T06:00:00.000Z',
    to_at: '2026-12-19T18:00:00.000Z',
    permissions: GRANTED_STATUS.granted,
    records: [],
    daily_summaries: [],
    metadata: {},
  };

  beforeEach(() => {
    mocks.requestPermissions.mockReset();
    mocks.getGrantedPermissions.mockReset();
    mocks.isAvailable.mockReset().mockResolvedValue({
      available: true,
      platform: 'health_connect',
      status: 'available',
    });
    mocks.syncRange.mockReset().mockResolvedValue(SYNC_PAYLOAD);
    mocks.post.mockReset().mockResolvedValue({ platform: 'health_connect' });
    mocks.listeners.clear();
  });

  it('does not reopen the Health Connect dialog when some permissions are already granted', async () => {
    // Parciales: faltan los que el usuario denegó a propósito. "Sincronizar" debe sincronizar.
    mocks.getGrantedPermissions.mockResolvedValueOnce({
      ...GRANTED_STATUS,
      missing: ['android.permission.health.READ_BLOOD_GLUCOSE'],
    });

    await connectedHealthService.sync(30, { ensureAuthorization: true });

    expect(mocks.requestPermissions).not.toHaveBeenCalled();
    expect(mocks.post).toHaveBeenCalledWith(
      '/connected-health/sync',
      expect.objectContaining({ platform: 'health_connect', sharing_enabled: true }),
    );
  });

  it('asks for permissions when there are none yet', async () => {
    mocks.getGrantedPermissions.mockResolvedValueOnce(EMPTY_STATUS);
    mocks.requestPermissions.mockResolvedValueOnce(GRANTED_STATUS);

    await connectedHealthService.sync(30, { ensureAuthorization: true });

    expect(mocks.requestPermissions).toHaveBeenCalledTimes(1);
    expect(mocks.post).toHaveBeenCalledTimes(1);
  });
});
