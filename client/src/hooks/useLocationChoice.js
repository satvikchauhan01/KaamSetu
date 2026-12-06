import { useCallback, useState } from 'react';
import { tk } from '../lib/i18nText.js';

const KEY = 'ks_location';

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return Number.isFinite(v?.lat) && Number.isFinite(v?.lng) ? v : null;
  } catch {
    return null;
  }
}

// The customer's search location, remembered on this device only. It is not
// sent anywhere until they search or book.
export function useLocationChoice() {
  const [location, setLocation] = useState(read);

  const choose = useCallback((value) => {
    setLocation(value);
    try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* private mode: keep it in memory */ }
  }, []);

  const locateDevice = useCallback(() => new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error(tk('This browser cannot share its location. Pick it on the map instead.')));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const value = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: tk('Your current location') };
        choose(value);
        resolve(value);
      },
      () => reject(new Error(tk('Location permission was denied. Pick it on the map instead.'))),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }), [choose]);

  return { location, choose, locateDevice };
}
