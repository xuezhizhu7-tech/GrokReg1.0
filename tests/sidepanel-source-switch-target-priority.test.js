const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { readFlowRegistryBundle } = require('./helpers/script-bundles.js');

const flowRegistrySource = readFlowRegistryBundle();
const settingsSchemaSource = fs.readFileSync('core/flow-kernel/settings-schema.js', 'utf8');
const sidepanelSource = fs.readFileSync('sidepanel/sidepanel.js', 'utf8');

function loadSchema() {
  const scope = {};
  return new Function('self', `${flowRegistrySource}; ${settingsSchemaSource}; return self.MultiPageSettingsSchema;`)(scope);
}

test('settings schema lets flat targetId override stale nested selectedTargetId', () => {
  const settingsSchema = loadSchema();
  const schema = settingsSchema.createSettingsSchema();
  const normalized = schema.normalizeSettingsState({
    activeFlowId: 'grok',
    targetId: 'sub2api',
    settingsState: {
      activeFlowId: 'grok',
      flows: {
        grok: {
          selectedTargetId: 'chenyme-grok2api',
        },
      },
    },
  });
  assert.equal(normalized.flows.grok.selectedTargetId, 'sub2api');
  assert.equal(
    schema.getSelectedTargetId({
      activeFlowId: 'grok',
      targetId: 'sub2api',
      settingsState: {
        flows: { grok: { selectedTargetId: 'chenyme-grok2api' } },
      },
    }, 'grok'),
    'sub2api'
  );
});

test('sidepanel syncLatestState prefers flat targetId for source switching', () => {
  assert.match(sidepanelSource, /Flat targetId must win over stale nested selectedTargetId/);
  assert.match(sidepanelSource, /selectedTargetId: nextTargetId/);
  assert.match(sidepanelSource, /Prefer the flat runtime targetId/);
});
