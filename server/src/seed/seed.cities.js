// Demo cities the seed can place providers around: `npm run seed -- --city lpu`.
// Every provider keeps the same offset (dLat, dLng) from the city point, so the
// layout, the distances and the ranking differences are the same in every city.
// Pune is the default and the city the Phase 10 evaluation used.
//
// For a city with `places`, each provider is labelled with the nearest place in the
// list. The coordinates are approximate (to about a kilometre): they only choose a
// label, they are never shown as an exact address.
import { DEMO_CITY } from './seed.data.js';

export const DEMO_CITIES = {
  pune: { ...DEMO_CITY },
  lpu: {
    name: 'LPU, Phagwara',
    lat: 31.2560,
    lng: 75.7051,
    places: [
      // [place, town, lat, lng]
      ['Law Gate', 'Phagwara', 31.2508, 75.7038],
      ['Chaheru', 'Phagwara', 31.2620, 75.6930],
      ['Maheru', 'Phagwara', 31.2470, 75.7200],
      ['Khajurla', 'Phagwara', 31.2780, 75.6750],
      ['Chachoki', 'Phagwara', 31.2370, 75.7420],
      ['Urban Estate', 'Phagwara', 31.2330, 75.7560],
      ['Model Town', 'Phagwara', 31.2270, 75.7700],
      ['Satnampura', 'Phagwara', 31.2200, 75.7650],
      ['Hargobind Nagar', 'Phagwara', 31.2300, 75.7820],
      ['Banga Road', 'Phagwara', 31.2250, 75.7950],
      ['Jalandhar Cantt', 'Jalandhar', 31.2880, 75.6350],
      ['Rama Mandi', 'Jalandhar', 31.3070, 75.6120],
      ['Defence Colony', 'Jalandhar', 31.3080, 75.5930],
    ],
  },
};

export function demoCity(key = 'pune') {
  const city = DEMO_CITIES[key];
  if (!city) throw new Error(`Unknown --city "${key}". Use one of: ${Object.keys(DEMO_CITIES).join(', ')}`);
  return city;
}

export const pointFor = (city, p) => ({ lat: city.lat + p.dLat, lng: city.lng + p.dLng });

// "Kothrud, Pune" in Pune; elsewhere the nearest named place, e.g. "Law Gate, Phagwara".
export function areaLabel(city, p) {
  if (!city.places) return `${p.area}, ${city.name}`;
  const { lat, lng } = pointFor(city, p);
  const kx = Math.cos((lat * Math.PI) / 180); // a degree of longitude is shorter away from the equator
  let best = city.places[0];
  let bestD = Infinity;
  for (const place of city.places) {
    const d = (place[2] - lat) ** 2 + ((place[3] - lng) * kx) ** 2;
    if (d < bestD) { best = place; bestD = d; }
  }
  return `${best[0]}, ${best[1]}`;
}
