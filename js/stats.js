// 날짜는 'YYYY-MM-DD' 문자열로 다루고, 계산은 UTC로 해서 시간대 영향을 없앤다.

const DAY = 86400000;
const toTime = (key) => Date.parse(`${key}T00:00:00Z`);
const toKey = (time) => new Date(time).toISOString().slice(0, 10);
const utcKey = (y, m, d) => toKey(Date.UTC(y, m, d));

export const addDays = (key, n) => toKey(toTime(key) + n * DAY);
export const diffDays = (from, to) => Math.round((toTime(to) - toTime(from)) / DAY);
export const weekday = (key) => new Date(toTime(key)).getUTCDay();

export function localToday(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function periodRange(unit, anchor) {
  const [y, m] = anchor.split('-').map(Number);
  if (unit === 'week') {
    const start = addDays(anchor, -((weekday(anchor) + 6) % 7)); // 월요일 시작
    return { start, end: addDays(start, 6) };
  }
  if (unit === 'month') return { start: utcKey(y, m - 1, 1), end: utcKey(y, m, 0) };
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

export function shiftAnchor(unit, anchor, direction) {
  const { start, end } = periodRange(unit, anchor);
  return periodRange(unit, direction < 0 ? addDays(start, -1) : addDays(end, 1)).start;
}

export function summarize(days, metric, start, end) {
  let total = 0;
  let count = 0;
  let best = null;
  for (let key = start; key <= end; key = addDays(key, 1)) {
    const value = days[key]?.[metric];
    if (value === undefined) continue;
    total += value;
    count += 1;
    if (!best || value > best.value) best = { date: key, value };
  }
  return { total, count, average: count ? total / count : null, best };
}

// 진행 중인 기간이면 직전 기간도 같은 지점까지만 잘라서 비교한다.
export function compare(days, metric, unit, anchor, today) {
  const range = periodRange(unit, anchor);
  const previous = periodRange(unit, addDays(range.start, -1));
  let end = range.end;
  let previousEnd = previous.end;
  let partial = false;

  if (today >= range.start && today < range.end) {
    const recorded = Object.keys(days)
      .filter((key) => key >= range.start && key <= today && days[key][metric] !== undefined)
      .sort();
    end = recorded.at(-1) ?? today;
    if (unit === 'year') {
      const [, m, d] = end.split('-').map(Number);
      const year = Number(previous.start.slice(0, 4));
      const lastDayOfMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
      previousEnd = utcKey(year, m - 1, Math.min(d, lastDayOfMonth));
    } else {
      const shifted = addDays(previous.start, diffDays(range.start, end));
      previousEnd = shifted < previous.end ? shifted : previous.end;
    }
    partial = true;
  }

  const now = summarize(days, metric, range.start, end);
  const before = summarize(days, metric, previous.start, previousEnd);
  const change = now.average !== null && before.average ? (now.average - before.average) / before.average : null;
  return { change, partial, previousAverage: before.average };
}

// 그래프 한 칸씩의 값. value가 null이면 기록 없음.
export function series(days, metric, unit, anchor) {
  const { start, end } = periodRange(unit, anchor);
  if (unit === 'year') {
    const year = Number(start.slice(0, 4));
    return Array.from({ length: 12 }, (_, month) => {
      const first = utcKey(year, month, 1);
      const stat = summarize(days, metric, first, utcKey(year, month + 1, 0));
      return { key: first, value: stat.average, count: stat.count };
    });
  }
  const items = [];
  for (let key = start; key <= end; key = addDays(key, 1)) {
    items.push({ key, value: days[key]?.[metric] ?? null });
  }
  return items;
}

export function latestDate(days) {
  return Object.keys(days).sort().at(-1) ?? null;
}
