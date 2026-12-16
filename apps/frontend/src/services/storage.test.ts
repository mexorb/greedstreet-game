import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDB } from 'idb';

vi.mock('idb', () => ({ openDB: vi.fn() }));

describe('clearing offline saves', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.mocked(openDB).mockReset();
  });

  it('surfaces a blocked open, closes the late connection, and retries with a fresh one', async () => {
    const blockedConnection = { close: vi.fn() } as unknown as Awaited<ReturnType<typeof openDB>>;
    const clear = vi.fn().mockResolvedValue(undefined);
    vi.mocked(openDB).mockImplementationOnce((_name, _version, callbacks) => {
      callbacks?.blocked?.(0, 1, new Event('blocked') as IDBVersionChangeEvent);
      return Promise.resolve(blockedConnection);
    }).mockResolvedValueOnce({ clear } as unknown as Awaited<ReturnType<typeof openDB>>);

    const { clearSavedGames } = await import('./storage');
    await expect(clearSavedGames()).rejects.toThrow(/offline storage is blocked/i);
    expect(blockedConnection.close).toHaveBeenCalledOnce();
    expect(clear).not.toHaveBeenCalled();

    await expect(clearSavedGames()).resolves.toBeUndefined();
    expect(openDB).toHaveBeenCalledTimes(2);
    expect(clear.mock.calls).toEqual([['games']]);
  });

  it('reports a failed transaction and never clears settings', async () => {
    const clear = vi.fn()
      .mockRejectedValueOnce(new DOMException('Write failed', 'AbortError'))
      .mockResolvedValueOnce(undefined);
    vi.mocked(openDB).mockResolvedValue({ clear } as unknown as Awaited<ReturnType<typeof openDB>>);
    const { clearSavedGames } = await import('./storage');

    await expect(clearSavedGames()).rejects.toMatchObject({ name: 'AbortError' });
    await expect(clearSavedGames()).resolves.toBeUndefined();
    expect(clear.mock.calls).toEqual([['games'], ['games']]);
  });
});
