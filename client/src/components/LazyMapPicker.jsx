import { Suspense, lazy } from 'react';
import { tr } from '../lib/i18nText.js';

// Leaflet is large, so the map loads only when a screen actually shows one.
const MapPicker = lazy(() => import('./MapPicker.jsx'));

export default function LazyMapPicker({ height = 300, ...props }) {
  return (
    <Suspense fallback={<div className="skeleton w-full rounded-2xl" style={{ height }} aria-label={tr('Loading map')} />}>
      <MapPicker height={height} {...props} />
    </Suspense>
  );
}
