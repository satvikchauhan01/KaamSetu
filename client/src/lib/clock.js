// The server's clock, as seen from this device (EC-29). A phone set to the wrong
// date would otherwise show the wrong "today" in the slot picker and wrong timers.
// The offset is learned once from GET /meta; until then the device clock is used.

let offsetMs = 0;

// Network delay makes the answer a little old; half the round trip is the usual estimate.
export function learnServerTime(serverIso, sentAt, receivedAt = Date.now()) {
  const server = new Date(serverIso).getTime();
  if (!Number.isFinite(server)) return offsetMs;
  const midpoint = sentAt + (receivedAt - sentAt) / 2;
  offsetMs = server - midpoint;
  return offsetMs;
}

export const serverOffsetMs = () => offsetMs;
export const serverNow = () => new Date(Date.now() + offsetMs);

// Only worth telling the user when it is large enough to change what they see.
export const clockLooksWrong = (offset = offsetMs) => Math.abs(offset) > 5 * 60 * 1000;
