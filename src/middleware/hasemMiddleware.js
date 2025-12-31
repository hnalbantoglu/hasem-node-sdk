/*
 Copyright (c) 2025 Hasem Security. All rights reserved.

 This source code is licensed and protected under applicable copyright laws.
 Unauthorized copying, distribution, modification, or use is strictly prohibited.
*/

// Core dependencies and internal helpers
const hasemreq = require("../../helpers/requestHelper");
const rateLimit = require("../../helpers/rateLimit");
const fs = require("fs");

// Preload static HTML templates used for 429 and 403 responses
const html429 = fs.readFileSync(__dirname + "/errors/429.html", "utf8");
const html403 = fs.readFileSync(__dirname + "/errors/403.html", "utf8");

/**
 * Simple high-resolution timer used to measure middleware processing duration.
 */
class PerformanceTimer {
    constructor() {
        // Capture start time in nanoseconds using high-resolution clock
        this.startTime = process.hrtime.bigint();
    }

    /**
     * Return the elapsed time in milliseconds since creation.
     * @returns {number}
     */
    elapsed() {
        const endTime = process.hrtime.bigint();
        return Number(endTime - this.startTime) / 1000000; // ns -> ms
    }
}

/**
 * Normalized configuration for the middleware with sensible defaults.
 */
class MiddlewareConfig {
    constructor(options = {}) {
        // Operating mode: "protect" blocks malicious traffic, any other value can be used for monitor-only
        this.mode = options.mode || "protect";
        // Enable logging of basic analytics (IP, URL, duration)
        this.analytics = options.analytics || false;
        // If true (default), block requests that fail validation
        this.blockMalicious = options.blockMalicious !== false;
        // Rate limit configuration with defaults: 60 requests per minute per IP
        this.rateLimit = {
            windowMs: 60000,
            max: 60,
            ...(options.rateLimit || {})
        };
    }

    /**
     * Whether the middleware should block failed validations.
     */
    shouldBlock() {
        return this.mode === "protect" && this.blockMalicious;
    }

    /**
     * Whether analytics logging is enabled.
     */
    shouldLog() {
        return this.analytics === true;
    }
}

/**
 * Responsible for calling the Hasem backend to validate the incoming request.
 */
class RequestValidator {
    constructor(apikey, config) {
        this.apikey = apikey;
        this.config = config;
        // Helper responsible for performing HTTP requests to Hasem API
        this.reqHelper = new hasemreq(apikey, config);
    }

    /**
     * Validate an Express request by sending it to Hasem API.
     * @param {import('express').Request} req
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async validate(req) {
        try {
            const response = await this.reqHelper.makerequest(
                "middleware/validate/",
                "POST",
                { req }
            );
            // Log the raw response for diagnostic purposes
            console.log(response);
            return {
                success: response.success === true,
                message: response.display_message || "Access denied"
            };
        } catch (error) {
            // Wrap and rethrow for unified error handling upstream
            throw new Error(`Validation failed: ${error.message}`);
        }
    }
}

/**
 * Utility to send standardized HTTP responses for error cases.
 */
class ResponseHandler {
    /** Send a 429 (Too Many Requests) HTML page */
    static sendRateLimitError(res) {
        return res.status(429).send(html429);
    }

    /** Send a 403 (Forbidden) HTML page with a dynamic message */
    static sendForbidden(res, message) {
        return res.status(403).send(
            html403.replace("{{message}}", message || "You do not have access to this content.")
        );
    }
}

/**
 * Minimal logger for observability and error reporting.
 */
class AnalyticsLogger {
    /** Log a successful request processing summary */
    static log(ip, url, duration) {
        console.log(`[Hasem Middleware] [${ip}] [${url}] Processed in ${duration.toFixed(2)}ms`);
    }

    /** Log an error with additional context */
    static error(error, context = {}) {
        console.error("[Hasem Middleware] Error:", {
            message: error.message,
            stack: error.stack,
            ...context
        });
    }
}

/**
 * Factory that returns an Express-compatible middleware function.
 * It enforces rate limits, validates requests through Hasem API,
 * optionally blocks malicious traffic, and logs analytics if enabled.
 *
 * @param {string} apikey - Hasem API key
 * @param {object} [options] - Middleware configuration
 * @returns {(req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => Promise<void>}
 */
function hasemMiddleware(apikey, options = {}) {
    if (!apikey || typeof apikey !== "string") {
        throw new Error("API key is required and must be a string");
    }

    const config = new MiddlewareConfig(options);
    const validator = new RequestValidator(apikey, config);

    return async function (req, res, next) {
        // Start timer for this request
        const timer = new PerformanceTimer();

        try {
            // 1) Apply simple in-memory rate limiting per IP
            const rateLimitResult = rateLimit(req.ip, config.rateLimit);
            
            if (rateLimitResult.limited === true) {
                if (config.shouldLog()) {
                    AnalyticsLogger.log(req.ip, req.originalUrl, timer.elapsed());
                }
                return ResponseHandler.sendRateLimitError(res);
            }

            // 2) Ask Hasem backend to validate the request
            const validationResult = await validator.validate(req);

            // 3) Optionally block malicious/failed validations
            if (!validationResult.success && config.shouldBlock()) {
                if (config.shouldLog()) {
                    AnalyticsLogger.log(req.ip, req.originalUrl, timer.elapsed());
                }
                return ResponseHandler.sendForbidden(res, validationResult.message);
            }

            // 4) Log analytics for successful pass-through
            if (config.shouldLog()) {
                AnalyticsLogger.log(req.ip, req.originalUrl, timer.elapsed());
            }

            // 5) Continue to the next middleware/route handler
            next();
        } catch (error) {
            // Swallow errors to avoid breaking the app; log for visibility
            AnalyticsLogger.error(error, {
                ip: req.ip,
                url: req.originalUrl,
                method: req.method
            });
            next();
        }
    };
}

module.exports = hasemMiddleware;