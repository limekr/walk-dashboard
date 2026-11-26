// tests/index.html에서 브라우저로 실행한다.
import { parseImport, mergeDays } from '../js/parse.js';
import { periodRange, shiftAnchor, summarize, compare, series } from '../js/stats.js';
import { load, save, toBackup, fromBackup } from '../js/store.js';

export const cases = [];
const test = (name, fn) => cases.push({ name, fn });

function equal(actual, expected) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`expected ${b}, got ${a}`);
}

test('기본 형식', () => {
  const r = parseImport('STEPS\n2026-11-26,8532\nDIST\n2026-11-26,6.12');
  equal(r.days, { '2026-11-26': { steps: 8532, km: 6.12 } });
  equal([r.dayCount, r.skipped, r.summedDays], [1, 0, 0]);
});

test('천 단위 쉼표, 단위, 한글 머리글, CR 줄바꿈', () => {
  const r = parseImport('걸음 수\r2026-1-5, 12,034 걸음\r거리\r2026.01.05\t8.5 km');
  equal(r.days, { '2026-01-05': { steps: 12034, km: 8.5 } });
});

test('미터와 마일은 km로 변환', () => {
  const r = parseImport('DIST\n2026-01-01,1500 m\n2026-01-02,1 mi');
  equal([r.days['2026-01-01'].km, r.days['2026-01-02'].km], [1.5, 1.609]);
});

test('같은 날짜 여러 줄은 합산', () => {
  const r = parseImport('STEPS\n2026-03-01,100\n2026-03-01,250');
  equal([r.days['2026-03-01'].steps, r.summedDays], [350, 1]);
});

test('잘못된 줄은 건너뛰고 센다', () => {
  const r = parseImport('2026-01-01,5\nSTEPS\n2026-02-30,10\nhello\n2026-01-02,abc\n2026-01-03,-4\n2026-01-04,10');
  equal([r.dayCount, r.skipped], [1, 5]);
});

test('병합은 새 값이 덮어쓰고 다른 항목은 유지', () => {
  const merged = mergeDays({ a: { steps: 1, km: 2 }, b: { steps: 3 } }, { a: { steps: 9 } });
  equal(merged, { a: { steps: 9, km: 2 }, b: { steps: 3 } });
});

test('기간 범위: 월요일 시작 주, 윤년, 연도 경계', () => {
  equal(periodRange('week', '2027-01-01'), { start: '2026-12-28', end: '2027-01-03' });
  equal(periodRange('month', '2028-02-10'), { start: '2028-02-01', end: '2028-02-29' });
  equal(shiftAnchor('month', '2026-01-15', -1), '2025-12-01');
  equal(shiftAnchor('year', '2026-06-01', 1), '2027-01-01');
});

test('기록 없는 날은 평균에서 빼고 0은 포함', () => {
  const days = { '2026-03-02': { steps: 0 }, '2026-03-04': { steps: 100 } };
  const s = summarize(days, 'steps', '2026-03-01', '2026-03-07');
  equal([s.total, s.count, s.average, s.best], [100, 2, 50, { date: '2026-03-04', value: 100 }]);
  equal(series(days, 'steps', 'week', '2026-03-04').map((i) => i.value), [0, null, 100, null, null, null, null]);
});

test('진행 중인 달은 직전 달의 같은 일수와 비교', () => {
  const days = {
    '2026-10-01': { steps: 100 }, '2026-10-02': { steps: 100 }, '2026-10-20': { steps: 900 },
    '2026-11-01': { steps: 150 }, '2026-11-02': { steps: 150 },
  };
  const r = compare(days, 'steps', 'month', '2026-11-01', '2026-11-27');
  equal([r.change, r.partial], [0.5, true]);
});

test('지난 기간은 직전 기간 전체와 비교, 비교 대상이 없으면 null', () => {
  const days = { '2026-10-20': { steps: 200 }, '2026-11-02': { steps: 100 } };
  equal(compare(days, 'steps', 'month', '2026-11-01', '2026-12-15').change, -0.5);
  equal(compare(days, 'steps', 'month', '2026-10-01', '2026-12-15').change, null);
});

test('연 비교는 윤일을 직전 해 2월 말로 맞춘다', () => {
  const days = { '2027-02-28': { steps: 100 }, '2027-03-01': { steps: 900 }, '2028-02-29': { steps: 100 } };
  equal(compare(days, 'steps', 'year', '2028-01-01', '2028-03-10').change, 0);
});

test('연 보기는 월별 일평균', () => {
  const items = series({ '2026-02-01': { km: 2 }, '2026-02-03': { km: 4 } }, 'km', 'year', '2026-05-05');
  equal([items.length, items[1].value, items[1].count, items[0].value], [12, 3, 2, null]);
});

test('저장 후 다시 읽기, 손상된 저장본은 빈 상태', () => {
  const memory = new Map();
  const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  const state = { days: { '2026-01-01': { steps: 1 } }, importedAt: '2026-01-02T00:00:00.000Z' };
  equal(save(state, storage), true);
  equal(load(storage), state);
  equal(load({ getItem: () => '{broken' }), { days: {}, importedAt: null });
});

test('백업 복원은 앱 식별자를 확인하고 잘못된 값을 버린다', () => {
  const state = { days: { '2026-01-01': { steps: 1, km: -3 }, 'bad': { steps: 2 } }, importedAt: null };
  equal(fromBackup(toBackup(state)), { days: { '2026-01-01': { steps: 1 } }, importedAt: null });
  equal(fromBackup('{"days":{}}'), null);
  equal(fromBackup('nope'), null);
});
