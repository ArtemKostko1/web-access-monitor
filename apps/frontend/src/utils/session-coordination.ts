const lockName = 'web-access-monitor:refresh';
const eventKey = 'web-access-monitor:session-event';

// Keep an IndexedDB read/write transaction alive until the request finishes.
// Transactions on the same object store are serialized across tabs.
async function indexedDbLock<T>(request: () => Promise<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open('web-access-monitor-session-lock', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('lock');
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('lock', 'readwrite');
      const store = tx.objectStore('lock');
      let started = false;
      let finished = false;
      let result: T;
      let failure: unknown;
      let failed = false;
      const pump = () => {
        const operation = store.get('lock');
        operation.onsuccess = () => {
          if (!started) {
            started = true;
            void Promise.resolve()
              .then(request)
              .then(
                (value) => {
                  result = value;
                  finished = true;
                },
                (error: unknown) => {
                  failed = true;
                  failure = error;
                  finished = true;
                },
              );
          }
          if (!finished) pump();
        };
      };
      tx.oncomplete = () => (failed ? reject(failure) : resolve(result));
      tx.onabort = () => reject(tx.error ?? new Error('Session lock aborted'));
      tx.onerror = () => reject(tx.error);
      pump();
    });
  } finally {
    db.close();
  }
}

export async function withSessionLock<T>(
  request: () => Promise<T>,
): Promise<T> {
  if (navigator.locks) return await navigator.locks.request(lockName, request);
  if (typeof indexedDB !== 'undefined') return indexedDbLock(request);
  return Promise.reject(new Error('Cross-tab session locking is unavailable'));
}

// The session id is a non-secret claim; tokens themselves are never persisted.
export function sessionId(token: string): string {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims: unknown = JSON.parse(atob(payload));
    if (
      typeof claims === 'object' &&
      claims !== null &&
      'sid' in claims &&
      typeof claims.sid === 'string'
    )
      return claims.sid;
  } catch {
    /* Invalid tokens cannot identify a session. */
  }
  return '';
}

type SessionEvent = { type: 'logout'; sessionId: string; nonce: string };
function isSessionEvent(value: unknown): value is SessionEvent {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'logout' &&
    'sessionId' in value &&
    typeof value.sessionId === 'string' &&
    'nonce' in value &&
    typeof value.nonce === 'string'
  );
}

export function listenForLogout(callback: (id: string) => void): () => void {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(eventKey);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (isSessionEvent(event.data)) callback(event.data.sessionId);
    };
    return () => channel.close();
  }
  const listener = (event: StorageEvent) => {
    if (event.key !== eventKey || !event.newValue) return;
    try {
      const data: unknown = JSON.parse(event.newValue);
      if (isSessionEvent(data)) callback(data.sessionId);
    } catch {
      /* Ignore unrelated malformed events. */
    }
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

export function announceLogout(id: string): void {
  const event: SessionEvent = {
    type: 'logout',
    sessionId: id,
    nonce: crypto.randomUUID(),
  };
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(eventKey);
    channel.postMessage(event);
    channel.close();
  } else {
    localStorage.setItem(eventKey, JSON.stringify(event));
    localStorage.removeItem(eventKey);
  }
}
