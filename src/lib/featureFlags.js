export const FLAG_DEFINITIONS = {
  musicRegistration: 'MUSIC_REGISTRATION',
  savedFootprints: 'SAVED_FOOTPRINTS',
  discoveryGuide: 'DISCOVERY_GUIDE',
};

// Missing values preserve the existing experience; malformed switches fail closed.
export function readSwitch(value, fallback = true) {
  if (value === undefined || value === '') return fallback;
  return String(value).trim().toLowerCase() === 'true';
}

export function isFeatureEnabled(name, userId, env = {}) {
  const key = FLAG_DEFINITIONS[name];
  if (!key || !readSwitch(env[`VITE_FLAG_${key}`])) return false;
  const targets = String(env[`VITE_FLAG_${key}_USERS`] ?? '')
    .split(',').map((id) => id.trim()).filter(Boolean);
  return targets.length === 0 || targets.includes(userId);
}

export function resolveFeatures(userId, env = {}) {
  return Object.fromEntries(Object.keys(FLAG_DEFINITIONS)
    .map((name) => [name, isFeatureEnabled(name, userId, env)]));
}
