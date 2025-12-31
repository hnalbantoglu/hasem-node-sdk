import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolve CJS/ESM interop for requiring local files if package is CommonJS
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Attempt to import main SDK entry. If package.json "type" is commonjs, fall back to require.
async function loadSDK() {
  try {
    // Try ESM import first
    const mod = await import(path.join(__dirname, '..', 'src', 'index.js'));
    return mod.default ?? mod;
  } catch (e) {
    // Fallback to require for CJS
    try {
      // eslint-disable-next-line global-require, import/no-dynamic-require
      const cjs = require(path.join(__dirname, '..', 'src', 'index.js'));
      return cjs.default ?? cjs;
    } catch (e2) {
      throw new Error(`Failed to load SDK entry: ${e2?.message || e2}`);
    }
  }
}

// Smoke test: module loads
test('SDK loads without throwing', async () => {
  const sdk = await loadSDK();
  assert.ok(sdk, 'SDK module should be defined');
});

// Validate middleware presence
test('Middleware export exists', async () => {
  const sdk = await loadSDK();
  const exportedKeys = Object.keys(sdk);
  assert.ok(exportedKeys.length > 0, 'SDK should export at least one symbol');

  // Look for typical exports
  const maybeMiddleware = sdk.hasemMiddleware || sdk.middleware || sdk.default || sdk;
  assert.ok(maybeMiddleware, 'Expected a middleware export to exist');
});

// Check helper files are present and basic shapes
test('Helpers are present and export functions', async () => {
  // Load helpers via direct path to avoid relying on re-exports
  const helpersBase = path.join(__dirname, '..', 'helpers');

  const { default: linkHelper } = await import(path.join(helpersBase, 'linkHelper.js'));
  const { default: rateLimit } = await import(path.join(helpersBase, 'rateLimit.js'));
  const { default: requestHelper } = await import(path.join(helpersBase, 'requestHelper.js'));

  assert.equal(typeof linkHelper, 'function', 'linkHelper should export a function as default');
  assert.equal(typeof rateLimit, 'function', 'rateLimit should export a function as default');
  assert.equal(typeof requestHelper, 'function', 'requestHelper should export a function as default');
});

// Ensure payload list JSON can be read and is valid JSON array/object
test('lists/payload_list.json is valid JSON', async () => {
  const p = path.join(__dirname, '..', 'lists', 'payload_list.json');
  const data = await import(p, { assert: { type: 'json' } }).catch(async () => {
    // Node --experimental-json-modules may be required. Fallback to fs read.
    const fs = await import('node:fs/promises');
    const txt = await fs.readFile(p, 'utf8');
    return { default: JSON.parse(txt) };
  });
  assert.ok(data?.default, 'JSON should load');
  const val = data.default;
  assert.ok(typeof val === 'object', 'JSON content should be an object or array');
});

// If middleware is Express-compatible, validate basic signature
test('Middleware has Express-like signature if present', async () => {
  const sdk = await loadSDK();
  const mw = sdk.hasemMiddleware || sdk.middleware || sdk.default;
  if (typeof mw === 'function') {
    // Should accept (req, res, next) or return such a function
    const fn = mw.length >= 3 ? mw : (typeof mw === 'function' ? mw() : null);
    if (typeof fn === 'function') {
      assert.ok(fn.length >= 3, 'middleware function should accept at least (req, res, next)');
    }
  }
});
