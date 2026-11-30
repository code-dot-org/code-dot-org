export const TIMEOUT_ERROR_NAME = 'TimeoutError';

/**
 * Like fetch, but rejects with an error named TIMEOUT_ERROR_NAME when no
 * response has started within `timeoutMs`. The server may still have acted
 * on the request.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    return await fetch(input, {...init, signal: controller.signal});
  } catch (error) {
    if (!timedOut) {
      throw error;
    }
    const timeout = new Error(`No response within ${timeoutMs / 1000} seconds`);
    timeout.name = TIMEOUT_ERROR_NAME;
    throw timeout;
  } finally {
    clearTimeout(timer);
  }
}
