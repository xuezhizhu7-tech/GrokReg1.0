const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

function loadVerificationFlowApi() {
  const source = fs.readFileSync('background/verification-flow.js', 'utf8');
  const globalScope = {};
  return new Function('self', `${source}; return self.MultiPageBackgroundVerificationFlow;`)(globalScope);
}

test('background imports verification flow module', () => {
  const source = fs.readFileSync('background.js', 'utf8');
  assert.match(source, /background\/verification-flow\.js/);
});

test('verification flow module exposes a factory', () => {
  assert.equal(typeof loadVerificationFlowApi()?.createVerificationFlowHelpers, 'function');
});

for (const provider of ['cloudflare-temp-email', 'cloudmail']) {
  test(`verification flow polls ${provider}`, async () => {
    const api = loadVerificationFlowApi();
    const calls = [];
    const poller = async (step, state, payload) => {
      calls.push({ step, state, payload });
      return { code: provider === 'cloudmail' ? '654321' : '123456', emailTimestamp: 2 };
    };
    const helpers = api.createVerificationFlowHelpers({
      buildVerificationPollPayload: (_step, _state, overrides) => ({
        step: 3,
        targetEmail: 'target@example.com',
        maxAttempts: 1,
        intervalMs: 1,
        ...overrides,
      }),
      pollCloudflareTempEmailVerificationCode: poller,
      pollCloudMailVerificationCode: poller,
      throwIfStopped: () => {},
    });

    const result = await helpers.pollFreshVerificationCode(
      3,
      { email: 'target@example.com' },
      { provider },
      { disableTimeBudgetCap: true }
    );

    assert.equal(result.code, provider === 'cloudmail' ? '654321' : '123456');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].payload.targetEmail, 'target@example.com');
  });
}

test('verification flow rejects removed providers', async () => {
  const helpers = loadVerificationFlowApi().createVerificationFlowHelpers({
    throwIfStopped: () => {},
  });
  await assert.rejects(
    () => helpers.pollFreshVerificationCode(3, {}, { provider: 'removed-provider' }),
    /仅支持 Cloudflare Temp Email 和 Cloud Mail/
  );
});
