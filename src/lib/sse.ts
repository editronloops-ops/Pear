export interface SseStreamCallbacks {
  onDelta: (text: string) => void;
  onDone: (durationMs: number) => void;
  signal: AbortSignal;
  authToken?: string | null;
  onUnauthorized?: () => void;
}

export async function consumeSseStream(
  url: string,
  payload: Record<string, unknown>,
  callbacks: SseStreamCallbacks
): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (callbacks.authToken) {
    headers.Authorization = `Bearer ${callbacks.authToken}`;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: callbacks.signal,
  });

  if (response.status === 401) {
    callbacks.onUnauthorized?.();
    throw new Error('Your session expired. Please sign in again.');
  }

  if (!response.ok) {
    let errMsg = `Request failed (${response.status})`;
    try {
      const json = await response.json();
      if (json && typeof json.message === 'string') errMsg = json.message;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(errMsg);
  }

  if (!response.body) {
    throw new Error('Streaming response body is unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let receivedDone = false;
  const startedAt = performance.now();

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      // Normalize CRLF to LF for clean event splitting
      buffer = buffer.replace(/\r\n/g, '\n');

      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const rawBlock = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf('\n\n');

        const lines = rawBlock.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(':')) continue;
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;

          let parsed: { type?: string; text?: string; durationMs?: number; message?: string };
          try {
            parsed = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (parsed.type === 'delta' && typeof parsed.text === 'string') {
            callbacks.onDelta(parsed.text);
          } else if (parsed.type === 'done') {
            receivedDone = true;
            callbacks.onDone(
              typeof parsed.durationMs === 'number'
                ? parsed.durationMs
                : Math.round(performance.now() - startedAt)
            );
          } else if (parsed.type === 'error') {
            throw new Error(parsed.message || 'Streaming error occurred.');
          }
        }
      }
    }

    if (!receivedDone && !callbacks.signal.aborted) {
      callbacks.onDone(Math.round(performance.now() - startedAt));
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore lock release errors
    }
  }
}
