export const VISITOR_KEY = 'herehear.visitor.v1';
export const EVENTS_KEY = 'herehear.experiment-events.v1';
export const MAX_EVENTS = 200;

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
      && ['exposure', 'cta_click'].includes(event.type)).slice(-MAX_EVENTS) : [];
  } catch { return []; }
}

export function trackExperimentEvent({ experiment, variant, visitorId, type }, storage = browserStorage()) {
  if (!experiment || !visitorId || !['A', 'B'].includes(variant)
      || !['exposure', 'cta_click'].includes(type)) return null;
  const events = readExperimentEvents(storage);
  // StrictMode and returning to the map must not duplicate an existing exposure.
  if (type === 'exposure' && events.some((event) => event.type === type
      && event.experiment === experiment && event.visitorId === visitorId)) return null;
  const event = { experiment, variant, visitorId, type, timestamp: new Date().toISOString() };
  try { storage?.setItem(EVENTS_KEY, JSON.stringify([...events, event].slice(-MAX_EVENTS))); }
  catch { /* Tracking failures must never block navigation. */ }
  return event;
}
