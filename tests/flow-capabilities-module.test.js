const test = require('node:test');
const assert = require('node:assert/strict');
const { readFlowCapabilitiesBundle } = require('./helpers/script-bundles.js');

const source = readFlowCapabilitiesBundle();

function loadApi() {
  const scope = {};
  return new Function('self', `${source}; return self.MultiPageFlowCapabilities;`)(scope);
}

test('flow capability registry only registers Grok and validates chenyme config', () => {
  const api = loadApi();
  const registry = api.createFlowCapabilityRegistry();

  const capabilityState = registry.resolveSidepanelCapabilities({
    state: {
      activeFlowId: 'grok',
      targetId: 'chenyme-grok2api',
    },
  });

  assert.equal(capabilityState.activeFlowId, 'grok');
  assert.deepEqual(capabilityState.supportedTargetIds, ['chenyme-grok2api', 'sub2api']);
  assert.equal(capabilityState.canShowPlusSettings, false);
  assert.equal(capabilityState.canShowPhoneSettings, false);
  assert.equal(capabilityState.canShowContributionMode, false);

  const chenymeMissing = registry.validateAutoRunStart({
    state: { activeFlowId: 'grok', targetId: 'chenyme-grok2api' },
  });
  assert.equal(chenymeMissing.ok, false);
  assert.equal(chenymeMissing.errors[0].code, 'chenyme_grok2api_config_required');

  const chenymeOk = registry.validateAutoRunStart({
    state: {
      activeFlowId: 'grok',
      targetId: 'chenyme-grok2api',
      chenymeGrok2ApiUrl: 'https://chenyme.example.com',
      chenymeGrok2ApiUsername: 'admin',
      chenymeGrok2ApiPassword: 'pass',
    },
  });
  assert.equal(chenymeOk.ok, true);
});
