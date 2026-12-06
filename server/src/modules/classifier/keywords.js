// M1, the keyword baseline (paper VI-C): a hand-made list per category in
// English, Hinglish and Hindi. The category with the most matching keywords wins.
// Hindi entries are stems where words change their ending (चूह for चूहा / चूहे).
import { normalize } from './text.js';

const LISTS = {
  electrician: [
    'fan', 'pankha', 'switch', 'socket', 'wiring', 'wire', 'mcb', 'spark', 'light', 'tube', 'tubelight', 'bulb',
    'power', 'bijli', 'current', 'inverter', 'meter', 'short circuit', 'electric',
    'पंख', 'स्विच', 'सॉकेट', 'वायरिंग', 'बिजली', 'करंट', 'लाइट', 'ट्यूब', 'इन्वर्टर', 'एमसीबी', 'चिंगारी',
  ],
  plumber: [
    'tap', 'nal', 'leak', 'pipe', 'drain', 'nali', 'flush', 'toilet', 'commode', 'basin', 'tanki', 'sewage',
    'shower', 'blocked', 'block', 'jam',
    'नल', 'पाइप', 'नाली', 'फ्लश', 'शौचालय', 'टंकी', 'टोंटी', 'बेसिन', 'लीक',
  ],
  carpenter: [
    'door', 'darwaza', 'hinge', 'wardrobe', 'almari', 'drawer', 'bed', 'chair', 'kursi', 'wood', 'wooden',
    'lakdi', 'cabinet', 'shelf', 'bookshelf', 'furniture', 'partition', 'curtain rod', 'rod', 'frame',
    'अलमारी', 'दरवाज', 'लकड', 'पलंग', 'दराज', 'कुर्सी', 'कब्ज', 'चौखट', 'फर्नीचर',
  ],
  ac_repair: [
    'ac', 'cooling', 'gas', 'compressor', 'split', 'outdoor unit', 'indoor unit', 'thanda',
    'एसी', 'कंप्रेसर', 'गैस', 'ठंडा',
  ],
  appliance_repair: [
    'washing machine', 'washing', 'fridge', 'refrigerator', 'microwave', 'geyser', 'mixer', 'grinder',
    'chimney', 'oven', 'machine',
    'वॉशिंग', 'मशीन', 'फ्रिज', 'माइक्रोवेव', 'गीजर', 'मिक्सर', 'चिमनी',
  ],
  painter: [
    'paint', 'painting', 'putty', 'texture', 'colour', 'color', 'rang', 'damp', 'selan', 'waterproofing',
    'touch up', 'polish',
    'पेंट', 'पुताई', 'रंग', 'पुट्टी', 'सीलन', 'टेक्सचर',
  ],
  home_cleaning: [
    'cleaning', 'clean', 'safai', 'saf', 'deep', 'sofa', 'carpet', 'mattress', 'tiles', 'stains', 'stain',
    'dag', 'greasy', 'cleanup',
    'सफाई', 'साफ', 'धुलाई', 'दाग', 'गद्दे', 'कालीन', 'सोफ',
  ],
  pest_control: [
    'cockroach', 'cockroaches', 'termite', 'termites', 'demak', 'bed bugs', 'khatmal', 'rat', 'rats', 'chuhe',
    'mosquito', 'mosquitoes', 'machhar', 'ants', 'chentiyan', 'lizard', 'lizards', 'chhipkali', 'pest', 'spiders',
    'कॉकरोच', 'दीमक', 'खटमल', 'चूह', 'मच्छर', 'चींटि', 'छिपकल', 'पेस्ट',
  ],
  salon_at_home: [
    'haircut', 'hair', 'bal', 'facial', 'waxing', 'makeup', 'manicure', 'pedicure', 'threading', 'eyebrow',
    'spa', 'massage', 'malish', 'bridal',
    'बाल', 'फेशियल', 'वैक्सिंग', 'मेकअप', 'मालिश', 'स्पा', 'मैनीक्योर', 'आइब्रो',
  ],
  ro_service: [
    'ro', 'purifier', 'filter', 'membrane', 'uv', 'khara', 'salty',
    'आरओ', 'प्यूरीफायर', 'फिल्टर', 'खारा',
  ],
};

// Keywords go through the same normalisation as the text ("paani" and "pani" both become "pani").
export const KEYWORDS = Object.freeze(Object.fromEntries(
  Object.entries(LISTS).map(([category, words]) => [category, [...new Set(words.map(normalize))]]),
));

const isDevanagari = (s) => /[ऀ-ॿ]/.test(s);

function matches(keyword, text, tokens) {
  if (keyword.includes(' ')) return ` ${text} `.includes(` ${keyword} `);
  if (isDevanagari(keyword)) return text.includes(keyword);
  // Short Latin words ("ac", "ro", "uv") must match a whole word; longer ones
  // may start a longer word ("leak" in "leaking").
  return tokens.some((t) => t === keyword || (keyword.length >= 4 && t.startsWith(keyword)));
}

// Returns every category with its number of matched keywords, best first. The
// confidence is the winner's share of all matches (0 when nothing matched).
export function classifyKeywords(rawText) {
  const text = normalize(rawText);
  const tokens = text.split(' ');
  const scores = Object.entries(KEYWORDS).map(([category, words]) => ({
    category,
    score: words.filter((k) => matches(k, text, tokens)).length,
  }));
  const total = scores.reduce((s, x) => s + x.score, 0);
  const ranked = scores
    .map((x) => ({ category: x.category, probability: total ? x.score / total : 0 }))
    .sort((a, b) => b.probability - a.probability);
  return { ranked, category: total ? ranked[0].category : null, confidence: ranked[0].probability };
}
