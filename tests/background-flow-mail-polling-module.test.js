const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

function loadFlowMailPollingApi() {
  const source = fs.readFileSync('background/flow-mail-polling.js', 'utf8');
  const globalScope = {};
  new Function('self', `${source}; return self;`)(globalScope);
  return globalScope.MultiPageBackgroundFlowMailPolling;
}

function createService(provider) {
  const api = loadFlowMailPollingApi();
  const calls = [];
  const logs = [];
  const buildCalls = [];
  const service = api.createFlowMailPollingService({
    addLog: async (message, level, options) => logs.push({ message, level, options }),
    buildVerificationPollPayloadForNode: (nodeId, state, overrides) => {
      buildCalls.push({ nodeId, state, overrides });
      return {
        nodeId,
        step: 3,
        targetEmail: state.email,
        maxAttempts: 2,
        intervalMs: 100,
        ...overrides,
      };
    },
    getMailConfig: () => ({
      provider,
      label: provider === 'cloudmail' ? 'Cloud Mail' : 'Cloudflare Temp Email',
    }),
    pollCloudflareTempEmailVerificationCode: async (step, state, payload) => {
      calls.push({ provider: 'cloudflare-temp-email', step, state, payload });
      return { code: '123456', emailTimestamp: 456 };
    },
    pollCloudMailVerificationCode: async (step, state, payload) => {
      calls.push({ provider: 'cloudmail', step, state, payload });
      return { code: '654321', emailTimestamp: 789 };
    },
  });
  return { buildCalls, calls, logs, service };
}

for (const provider of ['cloudflare-temp-email', 'cloudmail']) {
  test(`flow mail polling dispatches ${provider}`, async () => {
    const fixture = createService(provider);
    const result = await fixture.service.pollFlowVerificationCode({
      flowId: 'grok',
      nodeId: 'grok-submit-verification-code',
      state: { activeFlowId: 'grok', email: 'user@example.com' },
      step: 3,
      filterAfterTimestamp: 123,
      logStepKey: 'grok-submit-verification-code',
    });

    assert.equal(result.code, provider === 'cloudmail' ? '654321' : '123456');
    assert.equal(fixture.buildCalls.length, 1);
    assert.equal(fixture.buildCalls[0].overrides.filterAfterTimestamp, 123);
    assert.equal(fixture.calls.length, 1);
    assert.equal(fixture.calls[0].provider, provider);
    assert.equal(fixture.calls[0].payload.targetEmail, 'user@example.com');
    assert.equal(fixture.logs.length, 1);
  });
}

test('flow mail polling rejects removed providers', async () => {
  const fixture = createService('removed-provider');
  await assert.rejects(
    () => fixture.service.pollFlowVerificationCode({
      flowId: 'grok',
      nodeId: 'grok-submit-verification-code',
      state: { activeFlowId: 'grok', email: 'user@example.com' },
      step: 3,
    }),
    /仅支持 Cloudflare Temp Email 和 Cloud Mail/
  );
  assert.equal(fixture.calls.length, 0);
});
