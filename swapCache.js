const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CACHE_FILE = path.join(__dirname, 'swap_cache.json');
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Generate a unique ID for a pending swap
 */
function generateSwapId(userId, inputToken, outputToken, amount) {
  const data = `${userId}:${Date.now()}:${inputToken}:${outputToken}:${amount}`;
  return crypto.createHash('sha256').update(data).digest('hex').substring(0, 16);
}

/**
 * Load swap cache from disk
 */
function loadCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return {};
    const data = fs.readFileSync(CACHE_FILE, 'utf8');
    const cache = JSON.parse(data);
    // Clean expired entries
    const now = Date.now();
    const cleaned = {};
    for (const [id, entry] of Object.entries(cache)) {
      if (entry.expiresAt > now) {
        cleaned[id] = entry;
      }
    }
    return cleaned;
  } catch (err) {
    return {};
  }
}

/**
 * Save swap cache to disk
 */
function saveCache(cache) {
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
  } catch (err) {
    console.error('Failed to save swap cache:', err.message);
  }
}

/**
 * Store a pending swap
 */
function storeSwap(swapId, payload) {
  const cache = loadCache();
  cache[swapId] = {
    ...payload,
    createdAt: Date.now(),
    expiresAt: Date.now() + CACHE_TTL_MS
  };
  saveCache(cache);
  return swapId;
}

/**
 * Get a pending swap by ID
 */
function getSwap(swapId) {
  const cache = loadCache();
  const entry = cache[swapId];
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    delete cache[swapId];
    saveCache(cache);
    return null;
  }
  return entry;
}

/**
 * Delete a pending swap
 */
function deleteSwap(swapId) {
  const cache = loadCache();
  delete cache[swapId];
  saveCache(cache);
}

module.exports = {
  generateSwapId,
  storeSwap,
  getSwap,
  deleteSwap
};
