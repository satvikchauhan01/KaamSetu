// Generates the 5 ranking-study scenarios from seed.data.js for human evaluation (paper VIII-D).
// Each scenario contains up to 10 verified candidates with realistic Pune distances and prices,
// and an empty `judgments: []` array awaiting human participant rankings (R8.1).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEMO_CITY, DEMO_PROVIDERS, DEMO_SERVICES } from '../../server/src/seed/seed.data.js';
import { distanceKm } from '../../server/src/utils/geo.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(here, 'study-scenarios.json');

const SCENARIO_SPECS = [
  {
    id: 'normal-painter',
    title: 'Planned interior wall painting quote (Kothrud)',
    category: 'painter',
    urgent: false,
    userLocation: { lat: DEMO_CITY.lat - 0.01, lng: DEMO_CITY.lng - 0.02 },
  },
  {
    id: 'normal-carpenter',
    title: 'Door lock fitting & cabinet repair this week (Aundh)',
    category: 'carpenter',
    urgent: false,
    userLocation: { lat: DEMO_CITY.lat + 0.025, lng: DEMO_CITY.lng - 0.03 },
  },
  {
    id: 'normal-cleaning',
    title: 'Weekend kitchen deep cleaning (Koregaon Park)',
    category: 'home_cleaning',
    urgent: false,
    userLocation: { lat: DEMO_CITY.lat + 0.015, lng: DEMO_CITY.lng + 0.04 },
  },
  {
    id: 'urgent-electrician',
    title: 'Urgent main-switch tripping right now (Shivajinagar)',
    category: 'electrician',
    urgent: true,
    userLocation: { lat: DEMO_CITY.lat + 0.005, lng: DEMO_CITY.lng - 0.005 },
  },
  {
    id: 'urgent-plumber',
    title: 'Urgent pipe leakage in bathroom (Baner)',
    category: 'plumber',
    urgent: true,
    userLocation: { lat: DEMO_CITY.lat + 0.02, lng: DEMO_CITY.lng - 0.03 },
  },
];

const scaled = (paise, factor = 1) => Math.round((paise * factor) / 1000) * 1000;

function candidatesFor(spec) {
  const list = [];
  for (const [idx, p] of DEMO_PROVIDERS.entries()) {
    if (!p.verified) continue;
    const cats = [p.category, ...(p.also ?? [])];
    if (!cats.includes(spec.category)) continue;
    const loc = { lat: DEMO_CITY.lat + p.dLat, lng: DEMO_CITY.lng + p.dLng };
    const dist = Math.round(distanceKm(spec.userLocation, loc) * 10) / 10;
    const prices = DEMO_SERVICES[spec.category].map((s) => scaled(s.pricePaise ?? s.visitChargePaise, p.price));
    const hoursToSlot = p.hours === 'early' ? 2 : p.hours === 'late' ? 5 : p.hours === 'sunday' ? 1.5 : 3;
    list.push({
      id: `prov_${idx}`,
      name: p.name,
      area: p.area,
      distanceKm: dist,
      serviceRadiusKm: Math.max(p.radiusKm, Math.ceil(dist) + 1),
      ratingSum: 0,
      ratingCount: 0,
      pricePaise: Math.min(...prices),
      reliability: { acceptanceRate: 0.85, cancellationRate: 0.05, fromPlatform: true },
      hoursToSlot,
      slotLabel: hoursToSlot <= 2 ? 'today in 2h' : 'today',
      experienceYears: p.experienceYears,
    });
  }
  return list.slice(0, 10);
}

const study = {
  study: 'KaamSetu Ranking Quality Study (Paper Section VIII-D)',
  note: 'Generated from seed.data.js. Add real human top-5 choices under each scenario `judgments` array before scoring.',
  platformMean: null,
  scenarios: SCENARIO_SPECS.map((spec) => ({
    id: spec.id,
    title: spec.title,
    category: spec.category,
    urgent: spec.urgent,
    candidates: candidatesFor(spec),
    judgments: [],
  })),
};

fs.writeFileSync(OUT_FILE, `${JSON.stringify(study, null, 2)}\n`);
console.log(`Generated ${study.scenarios.length} scenarios -> ${path.relative(process.cwd(), OUT_FILE)}`);
for (const s of study.scenarios) {
  console.log(`- ${s.id} (${s.urgent ? 'urgent' : 'normal'}): ${s.candidates.length} candidates, ${s.judgments.length} judgments`);
}
