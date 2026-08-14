const test = require('node:test');
const assert = require('node:assert/strict');
const { readFlowRegistryBundle, readBundle } = require('./helpers/script-bundles.js');

const flowRegistrySource = readFlowRegistryBundle();
const settingsSchemaSource = readBundle(['core/flow-kernel/settings-schema.js']);

function loadApis() {
  const scope = {};
  return new Function('self', `${flowRegistrySource}; ${settingsSchemaSource}; return {
    flowRegistry: self.MultiPageFlowRegistry,
    settingsSchema: self.MultiPageSettingsSchema,
  };`)(scope);
}

test('flow registry exposes Grok-only product metadata', () => {
  const { flowRegistry } = loadApis();

  assert.deepEqual(flowRegistry.getRegisteredFlowIds(), ['grok']);
  assert.equal(flowRegistry.DEFAULT_FLOW_ID, 'grok');
  assert.equal(flowRegistry.normalizeFlowId('unknown'), 'grok');
  assert.equal(flowRegistry.normalizeFlowId('openai'), 'grok');
  assert.equal(flowRegistry.normalizeFlowId('kiro'), 'grok');
  assert.equal(flowRegistry.normalizeFlowId('grok'), 'grok');
  assert.equal(flowRegistry.getFlowLabel('grok'), 'Grok / xAI');
  assert.deepEqual(
    flowRegistry.getTargetOptions('grok').map((entry) => entry.id),
    ['chenyme-grok2api', 'sub2api']
  );
  assert.deepEqual(
    flowRegistry.getVisibleGroupIds('grok', 'chenyme-grok2api'),
    ['grok-runtime-status', 'shared-auto-run', 'grok-target-chenyme-grok2api', 'service-account', 'service-email']
  );
  assert.deepEqual(
    flowRegistry.getVisibleGroupIds('grok', 'chenyme-grok2api'),
    ['grok-runtime-status', 'shared-auto-run', 'grok-target-chenyme-grok2api', 'service-account', 'service-email']
  );
  assert.deepEqual(
    flowRegistry.getSettingsGroupDefinition('grok-target-chenyme-grok2api')?.rowIds,
    [
      'row-chenyme-grok2api-url',
      'row-chenyme-grok2api-username',
      'row-chenyme-grok2api-password',
    ]
  );
  assert.equal(flowRegistry.getFlowCapabilities('grok').supportsAccountContribution, false);
  assert.equal(flowRegistry.getFlowCapabilities('grok').canSwitchFlow, false);
  assert.deepEqual(
    flowRegistry.getFlowCapabilities('grok').supportedTargetIds,
    ['chenyme-grok2api', 'sub2api']
  );
});

test('settings schema normalizes Grok targets including chenyme credentials', () => {
  const { settingsSchema } = loadApis();
  const schema = settingsSchema.createSettingsSchema();

  const normalized = schema.normalizeSettingsState({
    activeFlowId: 'openai',
    targetId: 'chenyme-grok2api',
    chenymeGrok2ApiUrl: ' https://chenyme.example.com/admin ',
    chenymeGrok2ApiUsername: ' admin ',
    chenymeGrok2ApiPassword: ' secret ',
    grok2ApiUrl: ' https://grok2api.example.com ',
    grok2ApiAdminKey: ' key ',
  });
  const view = schema.buildSettingsView(normalized);

  assert.equal(normalized.activeFlowId, 'grok');
  assert.equal(normalized.flows.grok.selectedTargetId, 'chenyme-grok2api');
  assert.equal(normalized.flows.grok.targets['chenyme-grok2api'].baseUrl, 'https://chenyme.example.com/admin');
  assert.equal(normalized.flows.grok.targets['chenyme-grok2api'].username, 'admin');
  assert.equal(normalized.flows.grok.targets['chenyme-grok2api'].password, 'secret');
  assert.equal(normalized.flows.grok.targets.grok2api.baseUrl, 'https://grok2api.example.com');
  assert.equal(view.chenymeGrok2ApiUrl, 'https://chenyme.example.com/admin');
  assert.equal(view.chenymeGrok2ApiUsername, 'admin');
  assert.equal(view.grok2ApiUrl, 'https://grok2api.example.com');
});

test('settings schema keeps SUB2API credentials in the Grok-only settings view', () => {
  const { settingsSchema } = loadApis();
  const schema = settingsSchema.createSettingsSchema();

  const normalized = schema.normalizeSettingsState({
    activeFlowId: 'grok',
    targetId: 'sub2api',
    sub2apiUrl: ' https://sub2api.example.com/admin/accounts ',
    sub2apiEmail: ' admin@example.com ',
    sub2apiPassword: 'admin-secret',
  });
  const view = schema.buildSettingsView(normalized);

  assert.equal(normalized.activeFlowId, 'grok');
  assert.equal(normalized.flows.grok.targets.sub2api.sub2apiUrl, 'https://sub2api.example.com/admin/accounts');
  assert.equal(view.sub2apiUrl, 'https://sub2api.example.com/admin/accounts');
  assert.equal(view.sub2apiEmail, 'admin@example.com');
  assert.equal(view.sub2apiPassword, 'admin-secret');

  const restoredView = schema.buildSettingsView({
    settingsState: {
      activeFlowId: 'grok',
      flows: {
        grok: {
          selectedTargetId: 'sub2api',
          targets: {
            sub2api: {
              sub2apiUrl: 'https://restored.example.com/admin/accounts',
              sub2apiEmail: 'restored@example.com',
              sub2apiPassword: 'restored-secret',
            },
          },
        },
      },
    },
  });

  assert.equal(restoredView.sub2apiUrl, 'https://restored.example.com/admin/accounts');
  assert.equal(restoredView.sub2apiEmail, 'restored@example.com');
  assert.equal(restoredView.sub2apiPassword, 'restored-secret');
});
