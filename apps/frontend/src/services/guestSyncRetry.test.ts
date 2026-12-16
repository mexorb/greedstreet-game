import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGuestSyncRetry } from './guestSyncRetry';

describe('guest snapshot requests', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('recovers a dropped initial request and stops once a host snapshot arrives', () => {
    let snapshotReceived = false;
    const send = vi.fn()
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => {
        snapshotReceived = true;
        sync.stop();
      });
    const sync = createGuestSyncRetry(() => true, send);
    sync.start();
    sync.start();
    expect(send).toHaveBeenCalledTimes(1);
    expect(snapshotReceived).toBe(false);
    vi.runAllTimers();
    expect(snapshotReceived).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('bounds retries and allows a new attempt on reconnect', () => {
    let online = true;
    const send = vi.fn();
    const sync = createGuestSyncRetry(() => online, send);
    sync.start();
    vi.runAllTimers();
    expect(send).toHaveBeenCalledTimes(5);
    online = false;
    sync.start();
    expect(send).toHaveBeenCalledTimes(5);
    online = true;
    sync.start();
    expect(send).toHaveBeenCalledTimes(6);
    sync.stop();
  });
});
