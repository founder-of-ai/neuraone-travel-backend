const NodeCache = require('node-cache');

// Standard TTLs in seconds:
// Flights: 60s (live data updates frequently)
// Trains: 45s (live status updates frequently)
// AI Plan: 86400s (24 hours for identical itinerary requests)
const cache = new NodeCache({
  stdTTL: 60,
  checkperiod: 120,
  useClones: false,
});

/**
 * Normalizes query objects into consistent cache key strings
 */
function makeKey(prefix, params) {
  if (!params) return prefix;
  const sortedStr = Object.keys(params)
    .sort()
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .map((k) => `${k}=${String(params[k]).toLowerCase().trim()}`)
    .join('&');
  return `${prefix}:${sortedStr}`;
}

module.exports = {
  cache,
  makeKey,
};
