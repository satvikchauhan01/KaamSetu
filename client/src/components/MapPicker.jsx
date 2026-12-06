import { useEffect } from 'react';
import { Circle, CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { DEMO_CITY, OSM_ATTRIBUTION, OSM_TILES } from '../lib/config.js';
import { tr } from '../lib/i18nText.js';

function ClickToPick({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

// MapContainer only uses `center` on first render; this follows later changes
// (for example after "use my location").
function FollowValue({ value }) {
  const map = useMap();
  useEffect(() => {
    if (value) map.setView([value.lat, value.lng], map.getZoom(), { animate: true });
  }, [map, value]);
  return null;
}

// CircleMarker instead of Leaflet's default pin: the default pin images do not
// survive bundling without extra setup.
export default function MapPicker({ value, onChange, radiusKm, height = 300 }) {
  const start = value ?? DEMO_CITY;
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <MapContainer center={[start.lat, start.lng]} zoom={13} style={{ height }} scrollWheelZoom={false}>
        <TileLayer url={OSM_TILES} attribution={OSM_ATTRIBUTION} />
        {onChange && <ClickToPick onPick={onChange} />}
        <FollowValue value={value} />
        {value && radiusKm ? (
          <Circle center={[value.lat, value.lng]} radius={radiusKm * 1000} pathOptions={{ color: '#7352ff', weight: 1.5, fillOpacity: 0.1 }} />
        ) : null}
        {value && (
          <CircleMarker center={[value.lat, value.lng]} radius={10} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#6236f5', fillOpacity: 1 }} />
        )}
      </MapContainer>
      {onChange && <p className="bg-surface-2 px-3 py-2 text-xs text-muted">{tr('Tap or click on the map to move the point.')}</p>}
    </div>
  );
}
