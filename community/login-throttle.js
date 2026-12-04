const key = 'adlnocom.community.login-delay';
const idle = 15 * 60000;
let memory = {};

function state(now) {
  try { memory = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch {}
  return Number.isFinite(memory.at) && now < memory.at + idle ? memory : {};
}
export function remainingDelay(now = Date.now()) {
  return Math.max(0, (state(now).until || 0) - now);
}
export function recordFailure(code, now = Date.now()) {
  if (!['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/too-many-requests'].includes(code)) return;
  const count = (state(now).count || 0) + 1;
  const delay = code === 'auth/too-many-requests' ? 60000 : count < 5 ? 0 : Math.min(300000, 30000 * 2 ** (count - 5));
  memory = {at: now, count, until: now + delay};
  try { localStorage.setItem(key, JSON.stringify(memory)); } catch {}
}
export function clearFailures() {
  memory = {};
  try { localStorage.removeItem(key); } catch {}
}
