// 미리보기용 가짜 기록. 실제 데이터가 아니다.

import { addDays, weekday } from './stats.js';

export function sampleDays(today, length = 420) {
  const days = {};
  let seed = 7;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = length - 1; i >= 0; i -= 1) {
    if (random() < 0.04) continue; // 기록이 없는 날
    const key = addDays(today, -i);
    const weekend = weekday(key) % 6 === 0;
    const steps = Math.round(3000 + random() * 8000 + (weekend ? 1500 : 0));
    days[key] = { steps, km: Math.round(steps * (0.00068 + random() * 0.00008) * 100) / 100 };
  }
  return days;
}
