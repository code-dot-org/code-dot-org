const TIMEOUT_ERROR_NAME = 'AdaptiveTimeoutError';

export const isTimeout = (error: unknown) =>
  error instanceof Error && error.name === TIMEOUT_ERROR_NAME;

/** Rejects with an error isTimeout recognizes when `promise` takes over `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(
          Object.assign(new Error(`timed out after ${ms}ms`), {
            name: TIMEOUT_ERROR_NAME,
          })
        ),
      ms
    );
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}
