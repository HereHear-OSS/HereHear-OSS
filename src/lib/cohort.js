// Stable bucket shared by experiments and feature releases. Different salts isolate cohorts.
export function stableBucket(id, salt) {
  let hash = 2166136261;
  for (const character of `${salt}:${id}`) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0;
  }
  return hash % 100;
}
