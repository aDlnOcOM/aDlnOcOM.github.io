import {randomUUID} from 'node:crypto';

const durations = [20 * 60000, 40 * 60000, 24 * 3600000];
export class Rejection extends Error {
  constructor(status, code, until = 0) { super(code); Object.assign(this, {status, code, until}); }
}

// Each conditional write uses the ETag of the previous read. A lease prevents
// simultaneous tabs and HTTP retries from counting the same incident twice.
export async function moderate({id, body, archive = false}, {read, replace, classify, now = Date.now}) {
  const lease = randomUUID();
  const {state, etag} = await read();
  const time = now();
  const strikes = state?.strikes ?? 0;
  if (strikes >= 4 || state?.until > time) throw new Rejection(403, 'muted', state.until);
  if (state?.busyUntil > time) throw new Rejection(429, 'busy');
  if (state?.approved?.id === id && state.approved.body === body && state.approved.archive === archive && state.approved.expires > time) return;
  const usage = state?.windowEnd > time ? {windowEnd: state.windowEnd, checks: state.checks + 1} : {windowEnd: time + 60000, checks: 1};
  if (usage.checks > 30) throw new Rejection(429, 'rate', usage.windowEnd);
  const pending = {strikes, lease, busyUntil: time + 60000, ...usage};
  const locked = await replace(etag, pending);
  if (!locked) throw new Rejection(429, 'busy');
  let verdict = 'uncertain';
  try {
    verdict = await classify(body);
  } finally {
    const end = now();
    const next = {strikes, ...usage};
    if (verdict === 'violation' && !archive) {
      next.strikes = strikes + 1;
      next.until = durations[strikes] ? end + durations[strikes] : 0;
    } else if (verdict === 'allow') {
      next.approved = {id, body, archive, expires: end + 120000};
    }
    if (!await replace(locked, next)) throw new Rejection(409, 'retry');
    if (verdict === 'violation') throw archive ? new Rejection(422, 'archive-violation') : new Rejection(403, 'muted', next.until);
  }
  if (verdict !== 'allow') throw new Rejection(422, 'uncertain');
}
