// 단일 계열 SVG 막대그래프. 값이 null이면 막대를 그리지 않는다.

const NS = 'http://www.w3.org/2000/svg';
const HEIGHT = 200;
const PAD = { top: 8, right: 0, bottom: 20, left: 38 };

function node(name, attrs = {}, parent) {
  const element = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  parent?.append(element);
  return element;
}

export function niceScale(max, ticks = 4) {
  if (!(max > 0)) return { top: ticks, step: 1 };
  const raw = max / ticks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= raw);
  return { top: Math.ceil(max / step) * step, step };
}

const tickText = (value, top) =>
  top >= 10000 && value > 0 ? `${+(value / 1000).toFixed(1)}K` :(+value.toFixed(2)).toLocaleString('ko-KR');

// 위쪽만 둥글고 바닥은 각진 막대
function barPath(x, y, width, height) {
  const r = Math.min(4, width / 2, height);
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
}

export function renderChart(container, items, { selected, onSelect }) {
  const width = container.clientWidth || 320;
  const plotWidth = width - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const base = PAD.top + plotHeight;
  const { top, step } = niceScale(Math.max(0, ...items.map((item) => item.value ?? 0)));

  const svg = node('svg', { viewBox: `0 0 ${width} ${HEIGHT}`, height: HEIGHT });
  for (let i = 0; i <= Math.round(top / step); i += 1) {
    const y = base - (i * step * plotHeight) / top;
    node('line', { x1: PAD.left, x2: width, y1: y, y2: y, class: i ? 'grid' : 'axis' }, svg);
    node('text', { x: PAD.left - 6, y: y + 4, 'text-anchor': 'end' }, svg).textContent = tickText(i * step, top);
  }

  const slot = plotWidth / items.length;
  const barWidth = Math.max(2, Math.min(24, slot - 2));
  const columns = node('g', { class: selected === null ? '' : 'has-selection' }, svg);

  items.forEach((item, index) => {
    const x = PAD.left + index * slot;
    const column = node('g', {
      class: index === selected ? 'column selected' : 'column',
      role: 'button',
      tabindex: 0,
      'aria-label': item.description,
      'aria-pressed': index === selected,
      'data-index': index,
    }, columns);

    if (item.value !== null) {
      // 0은 기록 없음과 구분되도록 2px 막대를 남긴다.
      const height = Math.max(2, (item.value * plotHeight) / top);
      node('path', { d: barPath(x + (slot - barWidth) / 2, base - height, barWidth, height), class: 'bar' }, column);
    }
    node('rect', { x, y: PAD.top, width: slot, height: plotHeight, class: 'hit' }, column);

    if (item.tick) {
      node('text', { x: x + slot / 2, y: HEIGHT - 4, 'text-anchor': 'middle' }, svg).textContent = item.tick;
    }
    column.addEventListener('click', () => onSelect(index));
    column.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect(index);
      }
    });
  });

  container.replaceChildren(svg);
}
