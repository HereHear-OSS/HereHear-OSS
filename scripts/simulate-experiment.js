import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DISCOVERY_EXPERIMENT, assignDiscoveryVariant } from '../src/lib/experiments.js';
import { readExperimentEvents, trackExperimentEvent } from '../src/lib/experimentEvents.js';

// 13주차: 2주(14일) A/B 운영을 재현 가능한 합성 트래픽으로 시뮬레이션한다. 실제 사용자 데이터가 아니다.
// - 방문자 유형과 행동 확률은 LLM 페르소나(docs/evidence/week13/personas.json)의 가정값을 쓴다.
// - variant 할당, 노출 중복 제거, 이벤트 형식은 앱의 실제 코드(experiments.js, experimentEvents.js)를 그대로 쓴다.
// - 방문자마다 별도 저장소를 써서 브라우저 localStorage 를 흉내 낸다.
// 사용: node scripts/simulate-experiment.js [--seed 13] [--start 2026-11-26] [--days 14] [--daily 170]
const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, list) =>
  (value.startsWith('--') ? [...pairs, [value.slice(2), list[index + 1]]] : pairs), []));
const SEED = Number(args.seed ?? 13);
const START = args.start ?? '2026-11-26';
const DAYS = Number(args.days ?? 14);
const DAILY = Number(args.daily ?? 170);
const RETURN_RATE = 0.2; // 다음 날 이후 다시 방문할 확률
const OUT = args.out ?? 'docs/evidence/week13/ab-events.json';

// mulberry32: 같은 seed 면 항상 같은 결과
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = prng(SEED);
const { personas } = JSON.parse(readFileSync('docs/evidence/week13/personas.json', 'utf8'));
const pickPersona = () => {
  let r = random() * personas.reduce((sum, p) => sum + p.trafficShare, 0);
  return personas.find((p) => (r -= p.trafficShare) < 0) ?? personas.at(-1);
};
const memoryStorage = () => {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
};

const visitors = [];
const events = [];
const startMs = Date.parse(`${START}T00:00:00Z`);
const returning = new Map(); // day index -> visitors

for (let dayIndex = 0; dayIndex < DAYS; dayIndex++) {
  const dayStart = startMs + dayIndex * 86400000;
  const weekday = new Date(dayStart).getUTCDay();
  const weekendBoost = weekday === 0 || weekday === 6 ? 1.35 : 1; // 여행 서비스: 주말 방문 증가
  const count = Math.round(DAILY * weekendBoost * (0.85 + random() * 0.3));
  const today = [...(returning.get(dayIndex) ?? [])];
  for (let i = 0; i < count; i++) {
    const persona = pickPersona();
    const visitor = { visitorId: `sim-${dayIndex}-${i}`, persona: persona.id, storage: memoryStorage() };
    visitor.variant = assignDiscoveryVariant(visitor.visitorId);
    visitors.push(visitor);
    today.push(visitor);
  }
  for (const visitor of today) {
    const persona = personas.find((p) => p.id === visitor.persona);
    const at = (offsetMinutes) => new Date(dayStart + (8 * 60 + random() * 13 * 60 + offsetMinutes) * 60000);
    const base = { experiment: DISCOVERY_EXPERIMENT, variant: visitor.variant, visitorId: visitor.visitorId };
    const seenAt = at(0);
    trackExperimentEvent({ ...base, type: 'exposure' }, visitor.storage, seenAt);
    if (random() < persona.behavior[`click${visitor.variant}`]) {
      const clickAt = new Date(seenAt.getTime() + 20000);
      trackExperimentEvent({ ...base, type: 'cta_click' }, visitor.storage, clickAt);
      if (random() < persona.behavior.registerAfterClick) {
        trackExperimentEvent({ ...base, type: 'register_success' }, visitor.storage, new Date(clickAt.getTime() + 90000));
      }
    }
    if (!visitor.returned && random() < RETURN_RATE) {
      visitor.returned = true;
      const later = dayIndex + 1 + Math.floor(random() * 3);
      if (later < DAYS) returning.set(later, [...(returning.get(later) ?? []), visitor]);
    }
  }
}
for (const visitor of visitors) events.push(...readExperimentEvents(visitor.storage));
events.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

// 세그먼트(페르소나)별 등록 전환은 이벤트에 넣지 않고(개인 속성 비수집 원칙) 시뮬레이션 요약에만 남긴다.
const segments = Object.fromEntries(personas.map((p) => [p.id, { A: { visitors: 0, registered: 0 }, B: { visitors: 0, registered: 0 } }]));
const registered = new Set(events.filter((e) => e.type === 'register_success').map((e) => e.visitorId));
for (const visitor of visitors) {
  segments[visitor.persona][visitor.variant].visitors++;
  if (registered.has(visitor.visitorId)) segments[visitor.persona][visitor.variant].registered++;
}

mkdirSync('docs/evidence/week13', { recursive: true });
writeFileSync(OUT, JSON.stringify({
  source: 'synthetic simulation; not real user data',
  seed: SEED, start: START, days: DAYS, dailyBase: DAILY, returnRate: RETURN_RATE,
  visitors: visitors.length,
  segments,
  events,
}) + '\n');
console.log(`simulated ${visitors.length} visitors, ${events.length} events → ${OUT}`);
