import { useCallback, useEffect, useState } from 'react';

export interface Request<T> {
  data: T | null;
  error: string | null;
  reload: () => void;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Loads data and keeps showing the previous result while a new one is on its way.
 * `key` says what is being loaded: a new key loads again.
 */
export function useRequest<T>(load: () => Promise<T>, key: string): Request<T> {
  const [result, setResult] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    load()
      .then((data) => isCurrent && setResult({ data, error: null }))
      .catch((error: unknown) => isCurrent && setResult({ data: null, error: errorMessage(error) }));
    return () => {
      isCurrent = false;
    };
    // `load` is a new function on every render; `key` says when the answer would differ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  return { ...result, reload };
}
