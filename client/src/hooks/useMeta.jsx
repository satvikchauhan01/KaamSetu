import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { learnServerTime } from '../lib/clock.js';

const MetaContext = createContext({ meta: null, clockOffsetMs: 0 });

// Facts the server owns (its clock, limits, which payment gateway is live), loaded
// once per visit. If the call fails the app still works with the device clock.
export function MetaProvider({ children }) {
  const [state, setState] = useState({ meta: null, clockOffsetMs: 0 });
  useEffect(() => {
    let live = true;
    const sentAt = Date.now();
    api.get('/meta').then((meta) => {
      if (!live) return;
      const clockOffsetMs = learnServerTime(meta.serverTime, sentAt);
      setState({ meta, clockOffsetMs });
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  return <MetaContext.Provider value={state}>{children}</MetaContext.Provider>;
}

export const useMeta = () => useContext(MetaContext);
