import { useCallback, useEffect, useRef, useState } from 'react';

// Loads data once (and again when deps change). Ignores answers that arrive
// after a newer request started, so fast clicks never show stale data.
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const latest = useRef(0);

  const run = useCallback(async ({ quiet = false } = {}) => {
    const id = ++latest.current;
    if (!quiet) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fn();
      if (id === latest.current) setState({ data, error: null, loading: false });
      return data;
    } catch (error) {
      if (id === latest.current) setState((s) => ({ ...s, error, loading: false }));
      return null;
    }
    // The caller lists the dependencies of fn in deps.
  }, deps);

  useEffect(() => { run(); }, [run]);

  const setData = useCallback((data) => setState((s) => ({ ...s, data })), []);
  return { ...state, reload: run, setData };
}

// Runs a mutation and keeps its loading/error state for the button that started it.
export function useAction() {
  const [state, setState] = useState({ busy: null, error: null });
  const run = useCallback(async (key, fn) => {
    setState({ busy: key, error: null });
    try {
      const result = await fn();
      setState({ busy: null, error: null });
      return result;
    } catch (error) {
      setState({ busy: null, error });
      return undefined;
    }
  }, []);
  return { ...state, run, clearError: () => setState((s) => ({ ...s, error: null })) };
}
