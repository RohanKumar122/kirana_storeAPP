import { useCallback, useEffect, useState } from 'react';

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kirana' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Network problem. Please try again.'), { status: res.status });
  return data;
}

export const post = (path, body = {}) => api(path, { method: 'POST', body });
export const patch = (path, body) => api(path, { method: 'PATCH', body });

// Loads a GET endpoint; reload() refreshes without flashing a spinner.
export function useLoad(path) {
  const [state, setState] = useState({ path: null, data: null, error: null });
  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const data = await api(path);
      setState({ path, data, error: null });
    } catch (error) {
      setState((s) => ({ path, data: s.path === path ? s.data : null, error }));
    }
  }, [path]);
  useEffect(() => {
    let live = true;
    if (path) {
      api(path).then(
        (data) => live && setState({ path, data, error: null }),
        (error) => live && setState({ path, data: null, error }),
      );
    }
    return () => { live = false; };
  }, [path]);
  const fresh = state.path === path;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: !fresh, reload };
}
