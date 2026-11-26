// 기록은 이 기기의 localStorage에만 저장한다.

import { toDateKey } from './parse.js';

const KEY = 'walk-dashboard:v1';
const empty = () => ({ days: {}, importedAt: null });

// 저장본이나 백업에서 올바른 날짜와 숫자만 골라낸다.
export function sanitize(data) {
  if (!data || typeof data.days !== 'object' || data.days === null) return null;
  const days = {};
  for (const [key, record] of Object.entries(data.days)) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    if (!match || toDateKey(Number(match[1]), Number(match[2]), Number(match[3])) !== key) continue;
    const clean = {};
    for (const metric of ['steps', 'km']) {
      const value = record?.[metric];
      if (Number.isFinite(value) && value >= 0) clean[metric] = value;
    }
    if (Object.keys(clean).length) days[key] = clean;
  }
  return { days, importedAt: typeof data.importedAt === 'string' ? data.importedAt : null };
}

export function load(storage = globalThis.localStorage) {
  try {
    return sanitize(JSON.parse(storage.getItem(KEY))) ?? empty();
  } catch {
    return empty();
  }
}

export function save(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clear(storage = globalThis.localStorage) {
  try {
    storage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

export const toBackup = (state) => JSON.stringify({ app: 'walk-dashboard', version: 1, ...state });

export function fromBackup(text) {
  try {
    const data = JSON.parse(text);
    return data?.app === 'walk-dashboard' ? sanitize(data) : null;
  } catch {
    return null;
  }
}
