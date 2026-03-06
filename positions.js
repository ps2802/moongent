const fs = require('fs');
const path = require('path');
const axios = require('axios');

const POSITIONS_FILE = path.join(__dirname, 'data', 'positions.json');
const MAX_POSITIONS = 10;
const POLL_INTERVAL = 60000; // 60 seconds

// Ensure positions file exists
function ensurePositionsFile() {
  const dir = path.dirname(POSITIONS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(POSITIONS_FILE)) {
    fs.writeFileSync(POSITIONS_FILE, '[]');
  }
}

// Load positions from file
function loadPositions() {
  ensurePositionsFile();
  try {
    const data = fs.readFileSync(POSITIONS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    console.error('Error loading positions:', e.message);
    return [];
  }
}

// Save positions to file
function savePositions(positions) {
  ensurePositionsFile();
  try {
    fs.writeFileSync(POSITIONS_FILE, JSON.stringify(positions, null, 2));
  } catch (e) {
    console.error('Error saving positions:', e.message);
  }
}

// Add a new position
function addPosition(position) {
  const positions = loadPositions();
  if (positions.length >= MAX_POSITIONS) {
    return { success: false, error: 'Max 10 active positions reached' };
  }
  positions.push({
    ...position,
    id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
    createdAt: new Date().toISOString(),
    status: 'active'
  });
  savePositions(positions);
  return { success: true };
}

// Remove a position by ID
function removePosition(id) {
  const positions = loadPositions();
  const idx = positions.findIndex(p => p.id === id);
  if (idx === -1) return { success: false, error: 'Position not found' };
  positions.splice(idx, 1);
  savePositions(positions);
  return { success: true };
}

// Get position by symbol
function getPositionBySymbol(symbol) {
  const positions = loadPositions();
  return positions.find(p => p.symbol.toUpperCase() === symbol.toUpperCase() && p.status === 'active');
}

// Get all active positions
function getActivePositions() {
  return loadPositions().filter(p => p.status === 'active');
}

// Update position status
function updatePosition(id, updates) {
  const positions = loadPositions();
  const idx = positions.findIndex(p => p.id === id);
  if (idx === -1) return { success: false, error: 'Position not found' };
  positions[idx] = { ...positions[idx], ...updates };
  savePositions(positions);
  return { success: true, position: positions[idx] };
}

// Fetch price from DexScreener (public API)
async function fetchPrice(mint) {
  try {
    // Try DexScreener token API
    const response = await axios.get(`https://api.dexscreener.com/latest/dex/tokens/${mint}`, {
      timeout: 10000
    });
    
    const pairs = response.data?.pairs?.filter(p => p.chainId === 'solana');
    if (pairs && pairs.length > 0) {
      // Use highest volume pair
      const bestPair = pairs.sort((a, b) => (b.volume?.h24 || 0) - (a.volume?.h24 || 0))[0];
      const price = parseFloat(bestPair.priceUsd);
      return price > 0 ? price : null;
    }
    return null;
  } catch (e) {
    console.error(`Error fetching price for ${mint}:`, e.message);
    return null;
  }
}

// Calculate P&L
function calculatePnL(position, currentPrice) {
  const entryValue = position.usdcAmount;
  const tokenAmount = position.tokenAmount;
  const currentValue = tokenAmount * currentPrice;
  const pnlUsd = currentValue - entryValue;
  const pnlPct = (pnlUsd / entryValue) * 100;
  return { pnlUsd, pnlPct, currentValue };
}

// Check if TP or SL is hit
function checkTriggers(position, currentPrice) {
  const { pnlPct } = calculatePnL(position, currentPrice);
  
  if (pnlPct >= position.takeProfit) {
    return { triggered: true, action: 'take_profit', pnlPct };
  }
  if (pnlPct <= -position.stopLoss) {
    return { triggered: true, action: 'stop_loss', pnlPct };
  }
  return { triggered: false };
}

module.exports = {
  loadPositions,
  savePositions,
  addPosition,
  removePosition,
  getPositionBySymbol,
  getActivePositions,
  updatePosition,
  fetchPrice,
  calculatePnL,
  checkTriggers,
  MAX_POSITIONS,
  POLL_INTERVAL,
  POSITIONS_FILE
};
