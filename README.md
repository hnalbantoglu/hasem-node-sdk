## Hasem Middleware (Node)

This package provides middleware utilities designed for Node.js web applications, with a focus on request handling and rate limiting. The module is intended for production use in enterprise environments and is distributed with a clear configuration surface and minimal dependencies.

## Key Features

- Modular middleware for Express-style frameworks
- Configurable rate limiting and request helpers
- Minimal footprint and straightforward integration

## Installation

Install from npm:

```bash
npm install hasem-middleware
```

Or install from a local package or private registry as appropriate for your environment.

## Quick Start (Express)

This example demonstrates a minimal Express integration. The middleware exposes an API accepting an API key and an options object. Adjust the configuration values to match your operational requirements.

```javascript
const express = require('express');
const Hasem = require('hasem-middleware');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;

// Initialize the middleware with an API key and options
const hasem = new Hasem(process.env.HASEM_API_KEY || 'YOUR_API_KEY', {
    rateLimit: {
        // Time window in milliseconds
        windowMs: 60 * 1000,
        // Maximum requests per window per client
        max: 60
    }
});

// Attach middleware to the Express app
hasem.setupExpress(app);

app.get('/', (req, res) => {
    res.send('Service is running');
});

app.listen(port, () => {
    console.log(`Server started on port ${port}`);
});
```

## Configuration Options

- `rateLimit.windowMs` (number): Window duration in milliseconds. Default: `60000`.
- `rateLimit.max` (number): Maximum number of requests allowed per `windowMs`. Default: `60`.

Additional configuration keys may be available depending on package version. Refer to the package source or JSDoc for the full API surface.

## Operational Notes

- Use secure storage (for example, environment variables or a secrets manager) for API keys.
- Tune `rateLimit` values according to traffic patterns and SLAs.
- Combine this middleware with upstream caching and a CDN when serving large-scale traffic.

## Contributing

Contributions are welcome via pull requests. Follow the repository contribution guidelines and ensure that changes include tests and documentation when applicable.

## License

The license for this repository is defined in the project root. Consult the `LICENSE` file for details.

## Support and Contact

For integration questions or enterprise support options, contact the maintainer or your account representative.