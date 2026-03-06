const fs = require('fs');
const path = require('path');
const axios = require('axios');

const PREDICTION_POSITIONS_FILE = path.join(__dirname, 'data', 'prediction_positions.json');
const GAMMA_URL = 'https://gamma-api.polymarket.com/markets';

function ensurePredictionPositionsFile() {
  const dir = path.dirname(PREDICTION_POSITIONS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(PREDICTION_POSITIONS_FILE)) fs.writeFileSync(PREDICTION_POSITIONS_FILE, '[]');
}

function loadPredictionPositions() {
  ensurePredictionPositionsFile();
  try {
    return JSON.parse(fs.readFileSync(PREDICTION_POSITIONS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function getPredictionPosition(keywordOrSlug) {
  const positions = loadPredictionPositions();
  const q = String(keywordOrSlug || '').toLowerCase();
  return positions.find(p =>
    String(p.slug || '').toLowerCase() === q ||
    String(p.keyword || '').toLowerCase() === q ||
    String(p.title || '').toLowerCase().includes(q)
  );
}

function safeNum(v) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function parseJsonish(value, fallback = []) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return fallback; }
  }
  return fallback;
}

async function searchMarkets(keyword) {
  const q = String(keyword || '').trim();
  if (!q) return { success: false, error: 'Usage: /predict KEYWORD' };

  const { data } = await axios.get(GAMMA_URL, {
    params: { limit: 50, closed: false },
    timeout: 15000
  });

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = data
    .filter(m => m.active && !m.closed)
    .map(m => {
      const hay = [m.question, m.description, m.category, m.slug].join(' ').toLowerCase();
      const score = words.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
      return { m, score };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return safeNum(b.m.volume24hr || b.m.volume) - safeNum(a.m.volume24hr || a.m.volume);
    });

  if (!matches.length) return { success: false, error: `No active Polymarket matches for "${q}"` };

  const market = matches[0].m;
  const outcomes = parseJsonish(market.outcomes, ['Yes', 'No']);
  const prices = parseJsonish(market.outcomePrices, ['0', '0']);
  const yesIdx = outcomes.findIndex(o => String(o).toLowerCase() === 'yes');
  const noIdx = outcomes.findIndex(o => String(o).toLowerCase() === 'no');
  const yesProb = yesIdx >= 0 ? safeNum(prices[yesIdx]) : safeNum(prices[0]);
  const noProb = noIdx >= 0 ? safeNum(prices[noIdx]) : safeNum(prices[1] || (1 - yesProb));
  const movement24h = safeNum(market.oneDayPriceChange ?? market.priceChange24h ?? market.change24hr ?? 0) * 100;
  const volume24h = safeNum(market.volume24hr || market.volume24h || market.volume || 0);
  const position = getPredictionPosition(market.slug) || getPredictionPosition(q);

  return {
    success: true,
    market: {
      title: market.question,
      slug: market.slug,
      category: market.category,
      yesProb,
      noProb,
      movement24h,
      volume24h,
      url: `https://polymarket.com/event/${market.slug}`,
      position
    }
  };
}

function synthesizeCases(market) {
  const favored = market.yesProb >= market.noProb ? 'Yes' : 'No';
  const bull = `Synthesized: ${favored} is currently favored, ${market.movement24h >= 0 ? 'positive' : 'negative'} 24h momentum is visible, and volume suggests live attention.`;
  const bear = 'Synthesized: short-term odds can be noisy, liquidity can thin out fast, and price movement alone is not edge.';
  return { bull, bear };
}

function formatPredictMessage(market) {
  const { bull, bear } = synthesizeCases(market);
  let msg = '';
  msg += `🔮 ${market.title}\n\n`;
  msg += `📊 Implied odds\n`;
  msg += `• Yes: ${(market.yesProb * 100).toFixed(1)}%\n`;
  msg += `• No: ${(market.noProb * 100).toFixed(1)}%\n\n`;
  msg += `📈 24h movement: ${market.movement24h >= 0 ? '+' : ''}${market.movement24h.toFixed(2)}%\n`;
  msg += `💧 24h volume: $${market.volume24h.toFixed(0)}\n`;
  if (market.category) msg += `🏷️ Category: ${market.category}\n`;
  msg += `\n🐂 Bull case\n${bull}\n\n`;
  msg += `🐻 Bear case\n${bear}`;
  if (market.position) {
    msg += `\n\n🗂️ Saved note\n${market.position.note || 'Position context saved locally'}`;
  }
  return msg;
}

module.exports = {
  searchMarkets,
  formatPredictMessage,
  loadPredictionPositions,
  getPredictionPosition,
  PREDICTION_POSITIONS_FILE
};
