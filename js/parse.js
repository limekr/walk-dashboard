// 단축어가 클립보드에 넣은 텍스트를 날짜별 기록으로 바꾼다.

const HEADERS = {
  steps: /^(steps?|걸음( ?수)?)$/i,
  km: /^(dist(ance)?|거리)$/i,
};

const LINE = /^(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\.?\s*[,\t;|]\s*(.+)$/;
const VALUE = /^["']?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*([^\d"']*)["']?$/;

export function toDateKey(y, m, d) {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

function readValue(raw, metric) {
  const match = VALUE.exec(raw.trim());
  if (!match) return null;
  let value = Number(match[1].replace(/,/g, '') + (match[2] || ''));
  if (metric === 'km') {
    const unit = match[3].trim().toLowerCase();
    if (unit === 'm' || unit === '미터') value /= 1000;
    else if (unit === 'mi' || unit === '마일') value *= 1.609344;
  }
  return value;
}

export function parseImport(text) {
  const days = {};
  const seen = new Set();
  const summed = new Set();
  let metric = null;
  let skipped = 0;

  for (const rawLine of String(text).split(/\r\n|\r|\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const header = Object.keys(HEADERS).find((key) => HEADERS[key].test(line));
    if (header) {
      metric = header;
      continue;
    }

    const match = LINE.exec(line);
    const key = match && toDateKey(Number(match[1]), Number(match[2]), Number(match[3]));
    const value = key && metric ? readValue(match[4], metric) : null;
    if (value === null) {
      skipped += 1;
      continue;
    }

    const id = `${metric}:${key}`;
    days[key] ??= {};
    // 일 단위 그룹화가 빠지면 같은 날짜가 여러 줄로 오므로 더한다.
    if (seen.has(id)) {
      days[key][metric] += value;
      summed.add(key);
    } else {
      days[key][metric] = value;
      seen.add(id);
    }
  }

  for (const record of Object.values(days)) {
    if ('steps' in record) record.steps = Math.round(record.steps);
    if ('km' in record) record.km = Math.round(record.km * 1000) / 1000;
  }

  return { days, dayCount: Object.keys(days).length, skipped, summedDays: summed.size };
}

// 같은 날짜의 같은 항목은 새 값이 이긴다. 새 데이터에 없는 항목은 남긴다.
export function mergeDays(existing, incoming) {
  const merged = { ...existing };
  for (const [key, record] of Object.entries(incoming)) {
    merged[key] = { ...merged[key], ...record };
  }
  return merged;
}
