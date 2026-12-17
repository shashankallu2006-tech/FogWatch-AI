const cache = new Map()
const configuredMax = Number(process.env.CACHE_MAX_ENTRIES || 300)
const maxEntries = Number.isFinite(configuredMax) ? Math.max(10, Math.floor(configuredMax)) : 300

export async function cached(key, ttlMs, factory) {
  const existing = cache.get(key)
  if (existing && existing.expiresAt > Date.now()) {
    existing.lastUsed = Date.now()
    return { value: existing.value, cache: 'HIT' }
  }
  if (existing?.pending) {
    existing.lastUsed = Date.now()
    return { value: await existing.pending, cache: 'HIT' }
  }
  const pending = Promise.resolve().then(factory)
  cache.set(key, { pending, expiresAt: 0, lastUsed: Date.now() })
  let value
  try { value = await pending } catch (error) { if (cache.get(key)?.pending === pending) cache.delete(key); throw error }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs, lastUsed: Date.now() })
  if (cache.size > maxEntries) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0]
    if (oldest) cache.delete(oldest[0])
  }
  return { value, cache: 'MISS' }
}

export function cacheStats() {
  return { entries: cache.size, maxEntries }
}
