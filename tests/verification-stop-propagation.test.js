const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const STOP_MESSAGE = '流程已被用户停止。';

function loadApi() {
  const source = fs.readFileSync('background/verification-flow.js', 'utf8');
  const globalScope = {};
  return new Function('self', `${source}; return self.MultiPageBackgroundVerificationFlow;`)(globalScope);
}

test('verification polling preserves stop errors', async () => {
  const logs = [];
  const helpers = loadApi().createVerificationFlowHelpers({
    addLog: async (message, level) => logs.push({ message, level }),
    isStopError: (error) => error?.message === STOP_MESSAGE,
    pollCloudflareTempEmailVerificationCode: async () => {
      throw new Error(STOP_MESSAGE);
    },
    throwIfStopped: () => {},
  });

  await assert.rejects(
    () => helpers.pollFreshVerificationCode(
      4,
      {},
      { provider: 'cloudflare-temp-email' },
      { disableTimeBudgetCap: true }
    ),
    (error) => error?.message === STOP_MESSAGE
  );
  assert.deepEqual(logs, []);
});

test('verification fresh-code request stops before mail polling', async () => {
  const logs = [];
  let pollCalls = 0;
  const helpers = loadApi().createVerificationFlowHelpers({
    addLog: async (message, level) => logs.push({ message, level }),
    chrome: { tabs: { update: async () => {} } },
    getNodeIdByStepForState: () => 'fetch-login-code',
    getState: async () => ({}),
    getTabId: async () => 1,
    isStopError: (error) => error?.message === STOP_MESSAGE,
    pollCloudflareTempEmailVerificationCode: async () => {
      pollCalls += 1;
      return { code: '123456' };
    },
    sendToContentScript: async () => {
      throw new Error(STOP_MESSAGE);
    },
    throwIfStopped: () => {},
  });

  await assert.rejects(
    () => helpers.resolveVerificationStep(
      8,
      {},
      { provider: 'cloudflare-temp-email' },
      { requestFreshCodeFirst: true }
    ),
    (error) => error?.message === STOP_MESSAGE
  );
  assert.equal(pollCalls, 0);
  assert.deepEqual(logs, []);
});
