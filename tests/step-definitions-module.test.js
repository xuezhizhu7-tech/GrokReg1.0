const test = require('node:test');
const assert = require('node:assert/strict');
const { readStepDefinitionsBundle } = require('./helpers/script-bundles.js');

const source = readStepDefinitionsBundle();

function loadApi() {
  const scope = {};
  return new Function('self', `${source}; return self.MultiPageStepDefinitions;`)(scope);
}

test('step definitions module only exposes remaining Grok variants', () => {
  const api = loadApi();
  assert.deepEqual(api.getRegisteredFlowIds(), ['grok']);

  const chenymeSteps = api.getSteps({ activeFlowId: 'grok', targetId: 'chenyme-grok2api' });
  assert.deepStrictEqual(
    chenymeSteps.map((step) => step.key),
    [
      'grok-open-signup-page',
      'grok-submit-email',
      'grok-submit-verification-code',
      'grok-submit-profile',
      'grok-extract-sso-cookie',
      'grok-upload-sso-to-chenyme-grok2api',
    ]
  );

  const sub2apiSteps = api.getSteps({ activeFlowId: 'grok', targetId: 'sub2api' });
  assert.deepStrictEqual(
    sub2apiSteps.map((step) => step.key),
    [
      'grok-open-signup-page',
      'grok-submit-email',
      'grok-submit-verification-code',
      'grok-submit-profile',
      'grok-start-sub2api-oauth',
      'grok-complete-sub2api-oauth',
    ]
  );

  const fallback = api.getSteps({ activeFlowId: 'grok', targetId: 'webchat2api' });
  assert.equal(fallback.at(-1).key, 'grok-upload-sso-to-chenyme-grok2api');
});
