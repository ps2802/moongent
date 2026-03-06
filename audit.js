const fs = require('fs');
const path = require('path');

const AUDIT_LOG_FILE = path.join(__dirname, 'moongate_audit.log');

/**
 * Redact sensitive data from request/response bodies
 */
function redactSensitive(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  
  const redacted = JSON.parse(JSON.stringify(obj));
  
  // Redact any JWT or authorization tokens
  const sensitiveKeys = ['token', 'password', 'Authorization', 'authorization', 'accessToken', 'refreshToken'];
  
  function redactRecursive(obj) {
    for (const key in obj) {
      if (sensitiveKeys.includes(key)) {
        obj[key] = '[REDACTED]';
      } else if (typeof obj[key] === 'object' && obj[key] !== null) {
        redactRecursive(obj[key]);
      }
    }
  }
  
  redactRecursive(redacted);
  return redacted;
}

/**
 * Log an API call to the audit file (JSONL format)
 */
function logAudit({ command, url, method, requestBody, responseStatus, responseBody, error }) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    command,
    url,
    method,
    request_body: redactSensitive(requestBody),
    response_status: responseStatus,
    response_body: redactSensitive(responseBody),
    error: error ? error.message || String(error) : null
  };
  
  const logLine = JSON.stringify(logEntry) + '\n';
  
  try {
    fs.appendFileSync(AUDIT_LOG_FILE, logLine);
  } catch (err) {
    console.error('Failed to write audit log:', err.message);
  }
}

module.exports = { logAudit };
