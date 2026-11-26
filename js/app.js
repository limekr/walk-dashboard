import { parseImport, mergeDays } from './parse.js';
import { localToday, periodRange, shiftAnchor, summarize, compare, series, latestDate, weekday } from './stats.js';
import * as store from './store.js';
import { renderChart } from './chart.js';
import { sampleDays } from './sample.js';

const $ = (id) => document.getElementById(id);
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const UNIT_WORD = { week: '주', month: '달', year: '해' };

let saved = store.load();
let sample = null; // 샘플 보기 중이면 가짜 상태. 저장하지 않는다.
const view = { unit: 'week', metric: 'steps', anchor: latestDate(saved.days) ?? localToday(), selected: null };

const current = () => sample ?? saved;

const parts = (key) => key.split('-').map(Number);
const dayText = (key) => {
  const [, m, d] = parts(key);
  return `${m}월 ${d}일 (${WEEKDAYS[weekday(key)]})`;
};
const shortDate = (key) => {
  const [y, m, d] = parts(key);
  return `${y}. ${m}. ${d}.`;
};

function format(value, metric, withUnit = true) {
  if (value === null || value === undefined) return '–';
  const text = metric === 'steps'
    ? Math.round(value).toLocaleString('ko-KR')
    : value.toLocaleString('ko-KR', { maximumFractionDigits: value >= 100 ? 0 : 2 });
  return withUnit ? `${text}${metric === 'steps' ? '걸음' : 'km'}` : text;
}

function periodTitle(unit, { start, end }) {
  const [y, m, d] = parts(start);
  if (unit === 'year') return `${y}년`;
  if (unit === 'month') return `${y}년 ${m}월`;
  const [endYear, endMonth, endDay] = parts(end);
  const tail = endYear !== y ? `${endYear}. ${endMonth}. ${endDay}.` : `${endMonth}. ${endDay}.`;
  return `${y}. ${m}. ${d}. – ${tail}`;
}

function chartItems(days) {
  const { unit, metric, anchor } = view;
  return series(days, metric, unit, anchor).map((item) => {
    const [, m, d] = parts(item.key);
    let tick = '';
    if (unit === 'week') tick = WEEKDAYS[weekday(item.key)];
    else if (unit === 'year') tick = String(m);
    else if (d === 1 || d % 5 === 0) tick = String(d);
    const label = unit === 'year' ? `${m}월 일평균` : dayText(item.key);
    const valueText = item.value === null ? '기록 없음' : format(item.value, metric);
    return { ...item, tick, label, valueText, description: `${label} ${valueText}` };
  });
}

function drawChart(items) {
  $('readout').textContent = view.selected === null
    ? '막대를 누르면 값이 보여요'
    : items[view.selected].description;
  renderChart($('chart'), items, {
    selected: view.selected,
    onSelect(index) {
      const refocus = $('chart').contains(document.activeElement);
      view.selected = view.selected === index ? null : index;
      drawChart(items);
      if (refocus) $('chart').querySelector(`[data-index="${index}"]`).focus({ preventScroll: true });
    },
  });
}

function render() {
  const { days, importedAt } = current();
  const latest = latestDate(days);
  $('empty').hidden = latest !== null;
  $('dashboard').hidden = latest === null;
  $('sample-banner').hidden = sample === null;
  if (!latest) return;

  const { unit, metric, anchor } = view;
  const today = localToday();
  const range = periodRange(unit, anchor);

  $('latest-label').textContent = `${latest === today ? '오늘 · ' : '가장 최근 기록 · '}${dayText(latest)}`;
  $('latest-steps').textContent = format(days[latest].steps, 'steps', false);
  $('latest-km').textContent = format(days[latest].km, 'km');
  $('imported-at').textContent = importedAt
    ? `마지막으로 가져온 시각 ${new Date(importedAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}`
    : '';

  for (const button of document.querySelectorAll('[data-unit]')) {
    button.setAttribute('aria-pressed', button.dataset.unit === unit);
  }
  for (const button of document.querySelectorAll('[data-metric]')) {
    button.setAttribute('aria-pressed', button.dataset.metric === metric);
  }

  const metricName = metric === 'steps' ? '걸음 수' : '거리 (km)';
  $('period-title').textContent = periodTitle(unit, range);
  $('prev').disabled = range.start <= Object.keys(days).sort()[0];
  $('next').disabled = range.end >= (latest > today ? latest : today);
  $('chart-caption').textContent = unit === 'year' ? `월별 일평균 ${metricName}` : `일별 ${metricName}`;
  $('chart').style.setProperty('--series', `var(--${metric})`);

  const items = chartItems(days);
  drawChart(items);

  $('table-metric').textContent = metricName;
  $('table-body').replaceChildren(...items.map((item) => {
    const row = document.createElement('tr');
    for (const text of [item.label, item.valueText]) {
      row.insertCell().textContent = text;
    }
    return row;
  }));

  const stat = summarize(days, metric, range.start, range.end);
  $('stat-total').textContent = format(stat.count ? stat.total : null, metric);
  $('stat-count').textContent = `기록 ${stat.count}일`;
  $('stat-average').textContent = format(stat.average, metric);
  $('stat-best').textContent = format(stat.best?.value, metric);
  $('stat-best-date').textContent = stat.best ? shortDate(stat.best.date) : '';

  const { change, partial } = compare(days, metric, unit, anchor, today);
  const percent = change === null ? null : Math.round(change * 100);
  const changeElement = $('stat-change');
  changeElement.textContent = percent === null ? '–' : percent === 0 ? '변화 없음' : `${percent > 0 ? '▲' : '▼'} ${Math.abs(percent)}%`;
  changeElement.className = `value${percent > 0 ? ' up' : percent < 0 ? ' down' : ''}`;
  $('stat-change-note').textContent = percent === null
    ? '비교할 기록 없음'
    : `일평균, ${partial ? `지난 ${UNIT_WORD[unit]} 같은 시점까지` : `직전 ${UNIT_WORD[unit]} 전체`}와 비교`;

  $('distance-note').hidden = metric !== 'km';
}

function notify(text) {
  $('message').textContent = text;
  $('message').hidden = !text;
}

function resetView() {
  view.anchor = latestDate(current().days) ?? localToday();
  view.selected = null;
}

function commit(next) {
  const stored = store.save(next);
  saved = next;
  sample = null;
  resetView();
  render();
  return stored;
}

const SAVE_FAILED = ' 하지만 기기에 저장하지 못해서 앱을 닫으면 사라져요.';

function importText(text) {
  const result = parseImport(text);
  if (!result.dayCount) {
    notify('걷기 데이터를 찾지 못했어요. 단축어를 실행한 뒤 다시 가져오세요.');
    return false;
  }
  const stored = commit({ days: mergeDays(saved.days, result.days), importedAt: new Date().toISOString() });
  let text2 = `${result.dayCount}일치 기록을 가져왔어요.`;
  if (result.skipped) text2 += ` 읽지 못한 줄 ${result.skipped}개.`;
  if (result.summedDays) text2 += ` 같은 날짜가 여러 줄인 ${result.summedDays}일은 합산했어요.`;
  if (!stored) text2 += SAVE_FAILED;
  notify(text2);
  return true;
}

function openPaste() {
  $('paste-box').hidden = false;
  $('paste-text').focus();
}

function closePaste() {
  $('paste-box').hidden = true;
  $('paste-text').value = '';
}

const actions = {
  async import() {
    let text;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      notify('클립보드를 읽지 못했어요. 아래 칸에 직접 붙여넣으세요.');
      openPaste();
      return;
    }
    if (importText(text)) closePaste();
  },
  'open-paste': () => {
    openPaste();
    $('paste-box').scrollIntoView({ block: 'center' });
  },
  'close-paste': closePaste,
  sample() {
    sample = { days: sampleDays(localToday()), importedAt: null };
    notify('');
    resetView();
    render();
  },
  'exit-sample'() {
    sample = null;
    resetView();
    render();
  },
  async backup() {
    if (!latestDate(saved.days)) return notify('백업할 기록이 없어요.');
    const file = new File([store.toBackup(saved)], `walk-backup-${localToday()}.json`, { type: 'application/json' });
    // 홈 화면 앱에서는 내려받기보다 공유 시트가 안정적이다.
    if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  },
  restore: () => $('restore-file').click(),
  delete() {
    if (!latestDate(saved.days)) return notify('삭제할 기록이 없어요.');
    if (!confirm('저장된 걷기 기록을 모두 삭제할까요? 백업 파일이 없으면 되돌릴 수 없어요.')) return;
    if (!store.clear()) return notify('삭제하지 못했어요.');
    saved = store.load();
    sample = null;
    resetView();
    notify('모두 삭제했어요.');
    render();
  },
};

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { action, unit, metric } = button.dataset;
  if (action) actions[action]();
  if (unit || metric) {
    Object.assign(view, unit ? { unit } : { metric }, { selected: null });
    render();
  }
  if (button.id === 'prev' || button.id === 'next') {
    view.anchor = shiftAnchor(view.unit, view.anchor, button.id === 'prev' ? -1 : 1);
    view.selected = null;
    render();
  }
});

$('paste-box').addEventListener('submit', (event) => {
  event.preventDefault();
  if (importText($('paste-text').value)) closePaste();
});

$('restore-file').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  const backup = store.fromBackup(await file.text().catch(() => ''));
  if (!backup || !latestDate(backup.days)) return notify('이 앱의 백업 파일이 아니거나 기록이 없어요.');
  // 복원은 지금 기록에 합치고, 같은 날짜는 백업 값을 쓴다.
  const stored = commit({ days: mergeDays(saved.days, backup.days), importedAt: backup.importedAt ?? saved.importedAt });
  notify(`백업에서 ${Object.keys(backup.days).length}일치를 복원했어요.${stored ? '' : SAVE_FAILED}`);
});

let lastWidth = 0;
new ResizeObserver(([entry]) => {
  const width = Math.round(entry.contentRect.width);
  if (width && width !== lastWidth) {
    lastWidth = width;
    if (latestDate(current().days)) drawChart(chartItems(current().days));
  }
}).observe($('chart'));

// 앱으로 돌아왔을 때 날짜가 바뀌었으면 '오늘' 표시를 갱신한다.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) render();
});

render();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('오프라인 기능을 켜지 못했어요:', error));
}
