const amplitude = require('@amplitude/node');

const API_KEY = process.env.AMPLITUDE_API_KEY || require('fs').readFileSync(
  require('path').join(require('os').homedir(), '.openclaw/credentials/amplitude.key'),
  'utf8'
).trim();

// Initialize Amplitude for Node.js
const client = amplitude.init(API_KEY);

// User ID for tracking (your Telegram ID)
const USER_ID = process.env.ALLOWED_TELEGRAM_USER_ID || 'unknown';

/**
 * Track an event in Amplitude
 */
function track(eventName, properties = {}) {
  try {
    client.logEvent({
      event_type: eventName,
      user_id: String(USER_ID),
      event_properties: {
        ...properties,
        platform: 'telegram_bot',
        version: '1.0.0'
      },
      time: Date.now()
    });
    console.log(`📊 Tracked: ${eventName}`);
  } catch (e) {
    console.error('Analytics error:', e.message);
  }
}

/**
 * Track command usage
 */
function trackCommand(command, properties = {}) {
  track('command_used', {
    command,
    ...properties
  });
}

/**
 * Track swap initiation
 */
function trackSwapInitiated(fromToken, toToken, amount, source) {
  track('swap_initiated', {
    from_token: fromToken,
    to_token: toToken,
    amount_usd: amount,
    source: source // 'trending', 'buytrend', 'manual'
  });
}

/**
 * Track swap completion
 */
function trackSwapCompleted(fromToken, toToken, amount, success, error = null) {
  track('swap_completed', {
    from_token: fromToken,
    to_token: toToken,
    amount_usd: amount,
    success,
    error: error || undefined
  });
}

/**
 * Track position created
 */
function trackPositionCreated(token, amount, buyPrice) {
  track('position_created', {
    token,
    amount,
    buy_price: buyPrice
  });
}

/**
 * Track exit conditions set
 */
function trackExitSet(token, gainPercent, lossPercent) {
  track('exit_conditions_set', {
    token,
    gain_percent: gainPercent,
    loss_percent: lossPercent
  });
}

/**
 * Track auto-exit triggered
 */
function trackAutoExit(token, reason, pnlPercent) {
  track('auto_exit_triggered', {
    token,
    reason, // 'gain' or 'loss'
    pnl_percent: pnlPercent
  });
}

/**
 * Track trending view
 */
function trackTrendingView(tokens) {
  track('trending_viewed', {
    token_count: tokens.length,
    top_token: tokens[0]?.symbol || 'unknown'
  });
}

module.exports = {
  track,
  trackCommand,
  trackSwapInitiated,
  trackSwapCompleted,
  trackPositionCreated,
  trackExitSet,
  trackAutoExit,
  trackTrendingView
};
