export const VISITOR_KEY = 'herehear.visitor.v1';
export const EVENTS_KEY = 'herehear.experiment-events.v1';
export const MAX_EVENTS = 200;
// 13주차: 노출 → CTA 클릭 → 등록 성공까지 같은 variant 로 이어서 측정한다.
export const EVENT_TYPES = ['exposure', 'cta_click', 'register_success'];

export function browserStorage() {
  try { return window.localStorage; } catch { return null; }
}

let memoryVisitor;
export function getVisitorId(storage = browserStorage(), newId = () => crypto.randomUUID()) {
  try {
    const previous = storage?.getItem(VISITOR_KEY);
    if (previous) return previous;
  } catch { /* Storage can be blocked; keep a stable ID for this page session. */ }
  memoryVisitor ??= newId();
  try { storage?.setItem(VISITOR_KEY, memoryVisitor); } catch { /* Best effort. */ }
  return memoryVisitor;
}

export function readExperimentEvents(storage = browserStorage()) {
  try {
    const events = JSON.parse(storage?.getItem(EVENTS_KEY) ?? '[]');
    return Array.isArray(events) ? events.filter((event) => event && typeof event === 'object'
      && EVENT_TYPES.includes(event.type)).slice(-MAX_EVENTS) : [];
  } catch { return []; }
}

export function trackExperimentEvent({ experiment, variant, visitorId, type }, storage = browserStorage(), now = new Date()) {
  if (!experiment || !visitorId || !['A', 'B'].includes(variant)
      || !EVENT_TYPES.includes(type)) return null;
  const events = readExperimentEvents(storage);
  // StrictMode and returning to the map must not duplicate an existing exposure.
  if (type === 'exposure' && events.some((event) => event.type === type
      && event.experiment === experiment && event.visitorId === visitorId)) return null;
  const event = { experiment, variant, visitorId, type, timestamp: now.toISOString() };
  try { storage?.setItem(EVENTS_KEY, JSON.stringify([...events, event].slice(-MAX_EVENTS))); }
  catch { /* Tracking failures must never block navigation. */ }
  return event;
}
