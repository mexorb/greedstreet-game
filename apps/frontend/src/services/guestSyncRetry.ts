const RETRY_DELAYS = [400, 900, 1800, 3600];

export function createGuestSyncRetry(canRequest: () => boolean, send: () => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;

  function request(attempt: number) {
    timer = null;
    if (!canRequest()) return;
    const delay = RETRY_DELAYS[attempt];
    if (delay !== undefined) timer = setTimeout(() => request(attempt + 1), delay);
    send();
  }

  return {
    start() {
      if (timer === null) request(0);
    },
    stop() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
