// Where the map opens before the user picks a location. Matches the demo
// city in server/src/seed/seed.data.js; change both together.
export const DEMO_CITY = { name: 'Pune', lat: 18.5204, lng: 73.8567 };

export const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Empty locally (Vite proxies /api and /socket.io to localhost:5000) or when using
// same-origin Vercel rewrites; set VITE_API_URL in production to point to Render.
export const normalizeOrigin = (raw) => String(raw || '').trim().replace(/\/+$/, '');
export const API_ORIGIN = normalizeOrigin(import.meta.env?.VITE_API_URL);
export const apiPath = (path, origin = API_ORIGIN) => `${origin}/api/v1${path}`;
