/**
 * LRU Cache Implementation - Replaces Redis for free tier deployment
 * Handles 10000 items with TTL support
 */

class LRUCache {
  constructor(maxSize = 10000, ttlMs = 300000) {
    this.cache = new Map();
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
    this.hits = 0;
    this.misses = 0;
  }

  get(key) {
    const item = this.cache.get(key);
    if (!item) {
      this.misses++;
      return null;
    }
    
    // Check TTL
    if (Date.now() - item.time > this.ttlMs) {
      this.cache.delete(key);
      this.misses++;
      return null;
    }

    // Move to end (most recently used)
    this.cache.delete(key);
    this.cache.set(key, item);
    this.hits++;
    return item.value;
  }

  set(key, value, customTtlMs = null) {
    const ttl = customTtlMs || this.ttlMs;
    
    // Evict oldest if at capacity
    if (this.cache.size >= this.maxSize && !this.cache.has(key)) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    
    // Delete and re-add to move to end
    this.cache.delete(key);
    this.cache.set(key, { value, time: Date.now(), ttl });
    return true;
  }

  delete(key) {
    return this.cache.delete(key);
  }

  exists(key) {
    const item = this.cache.get(key);
    if (!item) return false;
    if (Date.now() - item.time > item.ttl) {
      this.cache.delete(key);
      return false;
    }
    return true;
  }

  // Increment operation for rate limiting
  async incr(key) {
    const current = this.get(key) || 0;
    this.set(key, current + 1);
    return current + 1;
  }

  // Set expiration (simulated)
  async expire(key, seconds) {
    const item = this.cache.get(key);
    if (item) {
      item.ttl = seconds * 1000;
      return true;
    }
    return false;
  }

  // Get stats
  getStats() {
    const total = this.hits + this.misses;
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      hitRate: total > 0 ? (this.hits / total * 100).toFixed(2) + '%' : 'N/A',
      hits: this.hits,
      misses: this.misses
    };
  }

  // Clear expired items
  cleanup() {
    const now = Date.now();
    for (const [key, item] of this.cache.entries()) {
      if (now - item.time > item.ttl) {
        this.cache.delete(key);
      }
    }
  }

  // Clear all
  flushAll() {
    this.cache.clear();
    this.hits = 0;
    this.misses = 0;
  }
}

// Create singleton instance
const cache = new LRUCache(
  parseInt(process.env.CACHE_MAX_SIZE || '10000'),
  parseInt(process.env.CACHE_TTL_MS || '300000')
);

// Auto-cleanup every 5 minutes
setInterval(() => cache.cleanup(), 300000);

export default cache;
export { LRUCache };
