// Where the map opens before the user picks a location, and the "demo city" quick
// pick. Matches DEMO_CITIES in server/src/seed/seed.cities.js: build with the same
// key the seed was run with (VITE_DEMO_CITY=lpu for `npm run seed -- --city lpu`).
export const DEMO_CITIES = {
  pune: { name: 'Pune', lat: 18.5204, lng: 73.8567 },
  lpu: { name: 'LPU, Phagwara', lat: 31.2560, lng: 75.7051 },
};
export const pickDemoCity = (key) => DEMO_CITIES[String(key || '').trim().toLowerCase()] ?? DEMO_CITIES.pune;
export const DEMO_CITY = pickDemoCity(import.meta.env?.VITE_DEMO_CITY);

export const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Empty locally (Vite proxies /api and /socket.io to localhost:5000) or when using
// same-origin Vercel rewrites; set VITE_API_URL in production to point to Render.
export const normalizeOrigin = (raw) => String(raw || '').trim().replace(/\/+$/, '');
export const API_ORIGIN = normalizeOrigin(import.meta.env?.VITE_API_URL);
export const apiPath = (path, origin = API_ORIGIN) => `${origin}/api/v1${path}`;
