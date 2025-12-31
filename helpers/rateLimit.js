/*
 Copyright (c) 2025 Hasem Security. All rights reserved.

 In-memory rate limiter with progressive backoff. Designed to be fast and
 dependency-free for single-process deployments. For multi-instance setups,
 consider a distributed store (e.g., Redis) instead of this local map.
*/
"use strict";

// Default configuration values for the limiter
const DEFAULT_CONFIG = {
  // Initial window length (ms)
  windowMs: 60_000,
  // Requests allowed per window before limiting
  maxRequests: 10,
  // Exponential backoff: window grows by backoffMultiplier^violations
  backoffMultiplier: 2,
  // Cap the backoff growth
  maxBackoffMultiplier: 8,
  // Not currently used but reserved for future enforcement logic
  violationThreshold: 3,
  // How often to cleanup expired entries (ms)
  cleanupInterval: 300_000, 
};

// Track per-IP counters and timers
const ipTracking = new Map();

// High-level metrics for observability
const metrics = {
  totalRequests: 0,
  totalLimited: 0,
  activeBlocks: 0,
  violations: new Map(),
};

// Periodically remove expired entries to bound memory usage
let cleanupTimer = null;
function startCleanupTimer() {
  if (cleanupTimer) return;

  cleanupTimer = setInterval(() => {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [ip, data] of ipTracking.entries()) {
      if (data.resetAt <= now) {
        ipTracking.delete(ip);
        metrics.violations.delete(ip);
        metrics.activeBlocks = Math.max(0, metrics.activeBlocks - 1);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.debug(`[RateLimit] Cleanup: Removed ${cleanedCount} expired entries`);
    }
  }, DEFAULT_CONFIG.cleanupInterval);

  // Let the event loop exit even if the timer is alive (when supported)
  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }
}

startCleanupTimer();

// Compute an exponentially increasing window based on violation count
function calculateProgressiveWindow(violationCount, baseWindow) {
  const multiplier = Math.min(
    DEFAULT_CONFIG.maxBackoffMultiplier,
    Math.pow(DEFAULT_CONFIG.backoffMultiplier, Math.max(0, violationCount - 1))
  );
  return baseWindow * multiplier;
}

// Read-only status for an IP, useful for admin/observability
function getRateLimitStatus(ip) {
  if (!ip) return null;

  const entry = ipTracking.get(ip);
  if (!entry) return null;

  const now = Date.now();
  const isActive = entry.resetAt > now;

  return {
    isLimited: isActive,
    requestCount: entry.count,
    maxRequests: entry.maxRequests,
    resetAt: entry.resetAt,
    resetIn: Math.max(0, entry.resetAt - now),
    violationCount: entry.violationCount,
    backoffMultiplier: entry.backoffMultiplier,
  };
}

// Main limiter function. Returns details so caller can decide response.
function isRateLimited(ip, options = {}) {
  if (!ip) return { limited: false, reason: 'invalid_ip' };

  metrics.totalRequests++;

  const windowMs = Number(options.windowMs || DEFAULT_CONFIG.windowMs);
  const maxRequests = Number(options.max || DEFAULT_CONFIG.maxRequests);

  const now = Date.now();
  let entry = ipTracking.get(ip);

  // Create or roll the window if expired
  if (!entry || entry.resetAt <= now) {
    entry = {
      count: 1,
      maxRequests: maxRequests,
      resetAt: now + windowMs,
      violationCount: 0,
      backoffMultiplier: 1,
      firstViolationTime: null,
      lastViolationTime: null,
    };
    ipTracking.set(ip, entry);
    return { limited: false, reason: 'new_window' };
  }

  // Increment and compare against limit
  entry.count += 1;

  if (entry.count > maxRequests) {
    metrics.totalLimited++;
  
    // Update violation metadata
    if (!entry.firstViolationTime) {
      entry.firstViolationTime = now;
    }
    entry.lastViolationTime = now;
    entry.violationCount += 1;

    // Exponential backoff for the next allowed attempt
    const progressiveWindow = calculateProgressiveWindow(entry.violationCount, windowMs);
    entry.resetAt = now + progressiveWindow;
    entry.backoffMultiplier = Math.min(
      DEFAULT_CONFIG.maxBackoffMultiplier,
      Math.pow(DEFAULT_CONFIG.backoffMultiplier, entry.violationCount - 1)
    );

    if (entry.violationCount === 1) {
      metrics.activeBlocks++;
    }

    // Persist violation history for later inspection
    if (!metrics.violations.has(ip)) {
      metrics.violations.set(ip, []);
    }
    metrics.violations.get(ip).push({
      timestamp: now,
      violationCount: entry.violationCount,
      backoffMultiplier: entry.backoffMultiplier,
    });

    return {
      limited: true,
      reason: 'rate_limit_exceeded',
      requestCount: entry.count,
      maxRequests: entry.maxRequests,
      resetAt: entry.resetAt,
      resetIn: progressiveWindow,
      violationCount: entry.violationCount,
      backoffMultiplier: entry.backoffMultiplier,
      retryAfter: Math.ceil(progressiveWindow / 1000),
    };
  }

  // Within limit; expose remaining budget
  return {
    limited: false,
    reason: 'within_limit',
    requestCount: entry.count,
    maxRequests: entry.maxRequests,
    remaining: maxRequests - entry.count,
  };
}

// Administrative helpers
function resetRateLimit(ip) {
  if (!ip) return false;
  const existed = ipTracking.has(ip);
  if (existed) {
    ipTracking.delete(ip);
    metrics.violations.delete(ip);
    metrics.activeBlocks = Math.max(0, metrics.activeBlocks - 1);
  }
  return existed;
}

function getMetrics() {
  return {
    totalRequests: metrics.totalRequests,
    totalLimited: metrics.totalLimited,
    activeBlocks: metrics.activeBlocks,
    limitRate: metrics.totalRequests > 0 
      ? ((metrics.totalLimited / metrics.totalRequests) * 100).toFixed(2) + '%'
      : '0%',
    trackedIPs: ipTracking.size,
    violationHistory: Object.fromEntries(metrics.violations),
  };
}

function clearAllLimits() {
  ipTracking.clear();
  metrics.violations.clear();
  metrics.activeBlocks = 0;
}

// Exports
module.exports = isRateLimited;
module.exports.getRateLimitStatus = getRateLimitStatus;
module.exports.resetRateLimit = resetRateLimit;
module.exports.getMetrics = getMetrics;
module.exports.clearAllLimits = clearAllLimits;
module.exports.DEFAULT_CONFIG = DEFAULT_CONFIG;
