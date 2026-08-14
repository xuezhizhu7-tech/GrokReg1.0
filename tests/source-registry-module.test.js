const test = require('node:test');
const assert = require('node:assert/strict');
const { readSourceRegistryBundle } = require('./helpers/script-bundles.js');

const source = readSourceRegistryBundle();

function loadRegistry() {
  const scope = {};
  return new Function('self', `${source}; return self.MultiPageSourceRegistry;`)(scope);
}

test('source registry exposes remaining Grok drivers', () => {
  const registry = loadRegistry().createSourceRegistry();
  assert.equal(registry.driverAcceptsCommand('flows/grok/background/register-runner', 'grok-extract-sso-cookie'), true);
  assert.equal(registry.driverAcceptsCommand('flows/grok/background/publisher-chenyme-grok2api', 'grok-upload-sso-to-chenyme-grok2api'), true);
  assert.equal(registry.driverAcceptsCommand('flows/grok/background/sub2api-oauth-runner', 'grok-start-sub2api-oauth'), true);
  assert.equal(registry.driverAcceptsCommand('flows/grok/background/publisher-webchat2api', 'grok-upload-sso-to-webchat2api'), false);
  assert.equal(registry.driverAcceptsCommand('flows/grok/background/publisher-grok2api', 'grok-upload-sso-to-grok2api'), false);
});
