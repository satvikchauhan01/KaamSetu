import { describe, expect, test } from 'vitest';
import { clockLooksWrong, learnServerTime, serverNow, serverOffsetMs } from './clock.js';

describe('server clock', () => {
  test('the offset accounts for half the round trip', () => {
    const sentAt = 1_000_000;
    const receivedAt = sentAt + 200; // 200 ms round trip
    const server = new Date(sentAt + 100 + 60_000).toISOString(); // server is one minute ahead
    expect(learnServerTime(server, sentAt, receivedAt)).toBe(60_000);
    expect(serverOffsetMs()).toBe(60_000);
    expect(Math.abs(serverNow().getTime() - (Date.now() + 60_000))).toBeLessThan(50);
  });

  test('a broken answer keeps the previous offset', () => {
    const before = serverOffsetMs();
    expect(learnServerTime('not a date', 0, 0)).toBe(before);
  });

  test('only offsets over five minutes are worth a warning', () => {
    expect(clockLooksWrong(60_000)).toBe(false);
    expect(clockLooksWrong(-6 * 60_000)).toBe(true);
  });
});
