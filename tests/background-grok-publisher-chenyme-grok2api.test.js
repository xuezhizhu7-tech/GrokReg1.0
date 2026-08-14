const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

function loadPublisherApi() {
  const stateSource = fs.readFileSync('flows/grok/background/state.js', 'utf8');
  const publisherSource = fs.readFileSync('flows/grok/background/publisher-chenyme-grok2api.js', 'utf8');
  const globalScope = {};
  new Function('self', `${stateSource}; ${publisherSource}; return self;`)(globalScope);
  return globalScope.MultiPageBackgroundGrokPublisherChenymeGrok2Api;
}

function createTextResponse(text, status = 200, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status >= 200 && status < 300 ? 'OK' : 'Error',
    headers: {
      get: (name) => headers[String(name || '').toLowerCase()] || null,
    },
    text: async () => text,
  };
}

function createJsonResponse(payload, status = 200) {
  return createTextResponse(JSON.stringify(payload), status, {
    'content-type': 'application/json',
  });
}

function getGrokRuntime(state = {}) {
  return state?.runtimeState?.flowState?.grok || {};
}

test('chenyme publisher normalizes origin URLs for login and import', () => {
  const api = loadPublisherApi();

  assert.equal(
    api.buildChenymeLoginUrl('https://chenyme.example.com/admin/deep?x=1'),
    'https://chenyme.example.com/api/admin/v1/auth/login'
  );
  assert.equal(
    api.buildChenymeWebImportUrl('127.0.0.1:8000/path'),
    'http://127.0.0.1:8000/api/admin/v1/accounts/web/import'
  );
  assert.throws(() => api.buildChenymeLoginUrl(''), /缺少 GROK2API 地址/);
  assert.throws(() => api.buildChenymeLoginUrl('ftp://example.com'), /只支持 http 或 https/);
});

test('chenyme publisher extracts access token from nested login envelope', () => {
  const api = loadPublisherApi();
  assert.equal(
    api.extractAccessToken({
      data: {
        tokens: { accessToken: 'jwt-token' },
      },
    }),
    'jwt-token'
  );
  assert.equal(
    api.extractAccessToken({
      tokens: { access_token: 'legacy-token' },
    }),
    'legacy-token'
  );
});

test('chenyme publisher parses SSE complete and error events', () => {
  const api = loadPublisherApi();
  const events = api.parseSseEvents([
    ': connected',
    'event: progress',
    'data: {"completed":1,"total":1,"phase":"importing"}',
    '',
    'event: complete',
    'data: {"created":1,"updated":0,"skipped":0,"synced":1,"syncFailed":0}',
    '',
  ].join('\n'));

  assert.equal(events.length, 2);
  assert.equal(events[1].event, 'complete');
  assert.equal(events[1].data.created, 1);

  const summary = api.summarizeImportResult({ created: 0, updated: 0, skipped: 1 });
  assert.equal(summary.accepted, 1);
  assert.equal(summary.message, '新增 0 个，更新 0 个，跳过 1 个');
});

test('chenyme publisher logs in then posts multipart SSO import', async () => {
  const api = loadPublisherApi();
  const requests = [];

  const result = await api.uploadGrokSsoToChenymeGrok2Api(
    'https://chenyme.example.com/admin',
    'admin',
    'secret-pass',
    'grok-sso-token',
    async (url, options = {}) => {
      const entry = {
        url,
        method: options.method,
        headers: options.headers || {},
        body: options.body,
        signal: options.signal,
      };
      requests.push(entry);
      if (url.endsWith('/auth/login')) {
        return createJsonResponse({
          data: {
            tokens: {
              accessToken: 'jwt-access',
              accessTokenExpiresAt: '2099-01-01T00:00:00Z',
            },
          },
        });
      }
      return createTextResponse(
        'event: complete\ndata: {"created":1,"updated":0,"skipped":0,"synced":1,"syncFailed":0}\n\n',
        200,
        { 'content-type': 'text/event-stream' }
      );
    }
  );

  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, 'https://chenyme.example.com/api/admin/v1/auth/login');
  assert.equal(requests[0].method, 'POST');
  assert.equal(JSON.parse(requests[0].body).username, 'admin');
  assert.equal(JSON.parse(requests[0].body).password, 'secret-pass');

  assert.equal(requests[1].url, 'https://chenyme.example.com/api/admin/v1/accounts/web/import');
  assert.equal(requests[1].method, 'POST');
  assert.equal(requests[1].headers.Authorization, 'Bearer jwt-access');
  assert.ok(requests[1].body instanceof FormData);
  const file = requests[1].body.get('file');
  assert.ok(file);
  assert.equal(file.name, 'silicon-octopus-sso.txt');
  if (typeof file.text === 'function') {
    assert.equal(await file.text(), 'grok-sso-token');
  }

  assert.equal(result.created, 1);
  assert.equal(result.skipped, 0);
  assert.match(result.message, /新增 1 个/);
});

test('chenyme publisher treats skipped duplicate as success', async () => {
  const api = loadPublisherApi();
  const result = await api.uploadGrokSsoToChenymeGrok2Api(
    'http://127.0.0.1:8000',
    'admin',
    'pass',
    'duplicate-sso',
    async (url) => {
      if (url.includes('/auth/login')) {
        return createJsonResponse({ data: { tokens: { accessToken: 'jwt' } } });
      }
      return createTextResponse(
        'event: complete\ndata: {"created":0,"updated":0,"skipped":1,"synced":0,"syncFailed":0}\n\n'
      );
    }
  );
  assert.equal(result.accepted, 1);
  assert.equal(result.skipped, 1);
});

test('chenyme publisher surfaces login and SSE errors without leaking secrets', async () => {
  const api = loadPublisherApi();

  await assert.rejects(
    () => api.uploadGrokSsoToChenymeGrok2Api(
      'http://127.0.0.1:8000',
      'admin-user',
      'secret-pass',
      'secret-sso',
      async () => createJsonResponse({
        error: { code: 'invalidCredentials', message: 'bad secret-pass for admin-user' },
      }, 401)
    ),
    (error) => {
      assert.match(error.message, /登录失败/);
      assert.match(error.message, /\[REDACTED\]/);
      assert.doesNotMatch(error.message, /secret-pass|admin-user|secret-sso/);
      return true;
    }
  );

  await assert.rejects(
    () => api.uploadGrokSsoToChenymeGrok2Api(
      'http://127.0.0.1:8000',
      'admin',
      'pass',
      'secret-sso',
      async (url) => {
        if (url.includes('/auth/login')) {
          return createJsonResponse({ data: { tokens: { accessToken: 'jwt-token' } } });
        }
        return createTextResponse(
          'event: error\ndata: {"code":"authImportFailed","message":"import secret-sso failed"}\n\n'
        );
      }
    ),
    (error) => {
      assert.match(error.message, /上传失败/);
      assert.match(error.message, /\[REDACTED\]/);
      assert.doesNotMatch(error.message, /secret-sso|jwt-token/);
      return true;
    }
  );
});

test('chenyme publisher requires credentials and sso cookie', async () => {
  const api = loadPublisherApi();
  let called = 0;
  const fetchImpl = async () => {
    called += 1;
    return createJsonResponse({ data: { tokens: { accessToken: 'jwt' } } });
  };

  await assert.rejects(
    () => api.uploadGrokSsoToChenymeGrok2Api('http://127.0.0.1:8000', '', 'pass', 'sso', fetchImpl),
    /缺少 GROK2API 管理员用户名/
  );
  await assert.rejects(
    () => api.uploadGrokSsoToChenymeGrok2Api('http://127.0.0.1:8000', 'admin', '', 'sso', fetchImpl),
    /缺少 GROK2API 管理员密码/
  );
  await assert.rejects(
    () => api.uploadGrokSsoToChenymeGrok2Api('http://127.0.0.1:8000', 'admin', 'pass', '', fetchImpl),
    /缺少 Grok SSO Cookie/
  );
  assert.equal(called, 0);
});

test('chenyme executor reads nested config and completes upload runtime', async () => {
  const api = loadPublisherApi();
  const requests = [];
  const logs = [];
  const completed = [];
  let liveState = {
    chenymeGrok2ApiUrl: 'https://stale.example.com',
    chenymeGrok2ApiUsername: 'stale-user',
    chenymeGrok2ApiPassword: 'stale-pass',
    settingsState: {
      flows: {
        grok: {
          targets: {
            'chenyme-grok2api': {
              baseUrl: 'https://chenyme.example.com',
              username: 'live-admin',
              password: 'live-pass',
            },
          },
        },
      },
    },
    runtimeState: {
      flowState: {
        grok: {
          sso: { currentCookie: 'live-sso' },
        },
      },
    },
  };

  const publisher = api.createChenymeGrok2ApiPublisher({
    addLog: async (message, level) => logs.push({ message, level }),
    completeNodeFromBackground: async (nodeId, payload) => completed.push({ nodeId, payload }),
    fetchImpl: async (url, options = {}) => {
      requests.push({
        url,
        authorization: options.headers?.Authorization || '',
        body: options.body,
      });
      if (url.includes('/auth/login')) {
        return createJsonResponse({ data: { tokens: { accessToken: 'jwt-live' } } });
      }
      return createTextResponse(
        'event: complete\ndata: {"created":0,"updated":1,"skipped":0,"synced":1,"syncFailed":0}\n\n'
      );
    },
    getState: async () => ({ ...liveState }),
    setState: async (updates = {}) => {
      liveState = {
        ...liveState,
        ...updates,
        runtimeState: {
          ...(liveState.runtimeState || {}),
          ...(updates.runtimeState || {}),
          flowState: {
            ...(liveState.runtimeState?.flowState || {}),
            ...(updates.runtimeState?.flowState || {}),
          },
        },
      };
    },
  });

  await publisher.executeGrokUploadSsoToChenymeGrok2Api({
    nodeId: 'grok-upload-sso-to-chenyme-grok2api',
  });

  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, 'https://chenyme.example.com/api/admin/v1/auth/login');
  assert.equal(requests[1].url, 'https://chenyme.example.com/api/admin/v1/accounts/web/import');
  assert.equal(requests[1].authorization, 'Bearer jwt-live');
  assert.equal(completed.length, 1);
  assert.equal(completed[0].nodeId, 'grok-upload-sso-to-chenyme-grok2api');
  assert.equal(getGrokRuntime(completed[0].payload).upload.targetId, 'chenyme-grok2api');
  assert.equal(getGrokRuntime(completed[0].payload).upload.status, 'uploaded');
  assert.match(getGrokRuntime(completed[0].payload).upload.message, /更新 1 个/);

  const serialized = JSON.stringify({
    logs,
    upload: getGrokRuntime(completed[0].payload).upload,
  });
  assert.doesNotMatch(serialized, /live-sso|live-pass|jwt-live/);
});

test('chenyme executor persists redacted failure without completing node', async () => {
  const api = loadPublisherApi();
  const logs = [];
  const completed = [];
  let liveState = {
    settingsState: {
      flows: {
        grok: {
          targets: {
            'chenyme-grok2api': {
              baseUrl: 'https://chenyme.example.com',
              username: 'admin',
              password: 'secret-pass',
            },
          },
        },
      },
    },
    runtimeState: {
      flowState: {
        grok: {
          sso: { currentCookie: 'secret-sso' },
        },
      },
    },
  };

  const publisher = api.createChenymeGrok2ApiPublisher({
    addLog: async (message, level) => logs.push({ message, level }),
    completeNodeFromBackground: async (nodeId, payload) => completed.push({ nodeId, payload }),
    fetchImpl: async () => createJsonResponse({
      error: { message: 'rejected secret-pass with secret-sso' },
    }, 401),
    getState: async () => ({ ...liveState }),
    setState: async (updates = {}) => {
      liveState = {
        ...liveState,
        ...updates,
        runtimeState: {
          ...(liveState.runtimeState || {}),
          ...(updates.runtimeState || {}),
          flowState: {
            ...(liveState.runtimeState?.flowState || {}),
            ...(updates.runtimeState?.flowState || {}),
          },
        },
      };
    },
  });

  await assert.rejects(
    () => publisher.executeGrokUploadSsoToChenymeGrok2Api({
      nodeId: 'grok-upload-sso-to-chenyme-grok2api',
    }),
    /\[REDACTED\]/
  );

  assert.equal(completed.length, 0);
  assert.equal(getGrokRuntime(liveState).upload.targetId, 'chenyme-grok2api');
  assert.equal(getGrokRuntime(liveState).upload.status, 'error');
  assert.doesNotMatch(JSON.stringify(logs), /secret-pass|secret-sso/);
});
