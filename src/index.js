/*
 Copyright (c) 2025 Hasem Security. All rights reserved.

 This source code is licensed and protected under applicable copyright laws.
 Unauthorized copying, distribution, modification, or use is strictly prohibited.
*/

/**
 * SDK entry class that exposes simple integration helpers.
 * Currently provides an Express integration method that wires the
 * Hasem security middleware with the provided API key and options.
 */
class Hasem {
    /**
     * Create a new Hasem SDK instance.
     * @param {string} apikey - Your Hasem API key used to authenticate requests.
     * @param {object} [options={}] - Optional configuration passed to the middleware.
     */
    constructor(apikey, options = {}) {
        // Persist credentials and options for later middleware setup
        this.apikey = apikey;
        this.options = options;
    }

    /**
     * Attach the Hasem middleware to an Express application.
     * @param {import('express').Express} app - An Express app instance.
     */
    setupExpress(app) {
        // Lazily require to avoid import cost for non-Express users
        const hasemMiddleware = require('./middleware/hasemMiddleware');
        // Register middleware with the stored API key and options
        app.use(hasemMiddleware(this.apikey, this.options));
    }
}

// Export the constructor so consumers can instantiate the SDK
module.exports = Hasem