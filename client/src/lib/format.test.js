import { describe, expect, test } from 'vitest';
import {
  addDays, dateLabel, durationLabel, indiaToday, priceLabel, ratingLabel, rupees, unitTime,
} from './format.js';

describe('rupees', () => {
  test('whole rupees have no decimals, paise do', () => {
    expect(rupees(29900)).toBe('₹299');
    expect(rupees(149950)).toBe('₹1,499.50');
    expect(rupees(0)).toBe('₹0');
  });
  test('Indian digit grouping', () => {
    expect(rupees(12345600)).toBe('₹1,23,456');
  });
});

describe('priceLabel', () => {
  test('shows each pricing model differently', () => {
    expect(priceLabel({ pricingModel: 'FIXED', pricePaise: 29900 })).toBe('₹299');
    expect(priceLabel({ pricingModel: 'HOURLY', pricePaise: 40000 })).toBe('₹400/hr');
    expect(priceLabel({ pricingModel: 'INSPECTION', visitChargePaise: 14900 })).toBe('Visit ₹149 + quote');
    expect(priceLabel({ pricingModel: 'INSPECTION', visitChargePaise: 0 })).toBe('Free visit + quote');
  });
});

describe('time and dates', () => {
  test('units become 12-hour times', () => {
    expect(unitTime(0)).toBe('12:00 AM');
    expect(unitTime(21)).toBe('10:30 AM');
    expect(unitTime(24)).toBe('12:00 PM');
    expect(unitTime(35)).toBe('5:30 PM');
  });
  test('India date is ahead of UTC late in the evening', () => {
    expect(indiaToday(new Date('2026-11-02T19:00:00Z'))).toBe('2026-11-03');
    expect(indiaToday(new Date('2026-11-02T18:00:00Z'))).toBe('2026-11-02');
  });
  test('addDays crosses months', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
  });
  test('dateLabel says Today and Tomorrow', () => {
    expect(dateLabel('2026-11-02', '2026-11-02')).toBe('Today');
    expect(dateLabel('2026-11-03', '2026-11-02')).toBe('Tomorrow');
    expect(dateLabel('2026-11-05', '2026-11-02')).toMatch(/Thu/);
  });
  test('durations read naturally', () => {
    expect(durationLabel(30)).toBe('30 min');
    expect(durationLabel(60)).toBe('1 hr');
    expect(durationLabel(90)).toBe('1 hr 30 min');
  });
});

test('ratingLabel shows New when there are no reviews (no invented ratings, R8.1)', () => {
  expect(ratingLabel({ average: null, count: 0 })).toBe('New');
  expect(ratingLabel({ average: 4.56, count: 1 })).toBe('4.6 / 5 (1 review)');
});
