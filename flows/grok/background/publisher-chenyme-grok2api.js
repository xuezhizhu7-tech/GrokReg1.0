(function attachBackgroundGrokPublisherChenymeGrok2Api(root, factory) {
  root.MultiPageBackgroundGrokPublisherChenymeGrok2Api = factory(root);
})(typeof self !== 'undefined' ? self : globalThis, function createBackgroundGrokPublisherChenymeGrok2ApiModule(root) {
  const grokStateApi = root?.MultiPageBackgroundGrokState || null;
  const LOGIN_PATH = '/api/admin/v1/auth/login';
  const WEB_IMPORT_PATH = '/api/admin/v1/accounts/web/import';
  const DEFAULT_REQUEST_TIMEOUT_MS = 30000;
  const SSO_UPLOAD_FILENAME = 'silicon-octopus-sso.txt';

  function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function cloneValue(value) {
    if (Array.isArray(value)) {
      return value.map((entry) => cloneValue(entry));
    }
    if (isPlainObject(value)) {
      return Object.fromEntries(
        Object.entries(value).map(([key, entryValue]) => [key, cloneValue(entryValue)])
      );
    }
    return value;
  }

  function deepMerge(baseValue, patchValue) {
    if (Array.isArray(patchValue)) {
      return patchValue.map((entry) => cloneValue(entry));
    }
    if (!isPlainObject(patchValue)) {
      return patchValue === undefined ? cloneValue(baseValue) : patchValue;
    }

    const baseObject = isPlainObject(baseValue) ? baseValue : {};
    const next = {
      ...cloneValue(baseObject),
    };
    Object.entries(patchValue).forEach(([key, value]) => {
      next[key] = deepMerge(baseObject[key], value);
    });
    return next;
  }

  function cleanString(value = '') {
    return String(value ?? '').trim();
  }

  function getErrorMessage(error) {
    return error instanceof Error ? error.message : cleanString(error) || '未知错误';
  }

  function sanitizeSensitiveMessage(value = '', sensitiveValues = []) {
    let message = cleanString(value).slice(0, 500);
    const secrets = Array.from(new Set(
      (Array.isArray(sensitiveValues) ? sensitiveValues : [])
        .map((entry) => cleanString(entry))
        .filter(Boolean)
        .sort((left, right) => right.length - left.length)
    ));
    secrets.forEach((secret) => {
      message = message.split(secret).join('[REDACTED]');
    });
    return message;
  }

  function formatErrorValue(value) {
    if (typeof value === 'string') {
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((entry) => formatErrorValue(entry)).filter(Boolean).join('; ');
    }
    if (isPlainObject(value)) {
      const nestedMessage = value.message || value.msg || value.error || value.detail;
      if (nestedMessage !== undefined) {
        return formatErrorValue(nestedMessage);
      }
      try {
        return JSON.stringify(value);
      } catch (_error) {
        return '';
      }
    }
    return cleanString(value);
  }

  async function readResponse(response) {
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch (_error) {
      json = null;
    }
    return { text, json };
  }

  function readChenymeErrorMessage(body = {}, fallback = '', sensitiveValues = []) {
    const rawMessage = body?.json?.error?.message
      ?? body?.json?.error
      ?? body?.json?.message
      ?? body?.json?.detail
      ?? body?.text
      ?? fallback;
    return sanitizeSensitiveMessage(formatErrorValue(rawMessage) || fallback, sensitiveValues);
  }

  function normalizeChenymeGrok2ApiBaseUrl(value = '') {
    const rawUrl = cleanString(value);
    if (!rawUrl) {
      throw new Error('缺少 GROK2API 地址。');
    }
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl) && !/^https?:\/\//i.test(rawUrl)) {
      throw new Error('GROK2API 地址只支持 http 或 https。');
    }
    const withProtocol = /^https?:\/\//i.test(rawUrl) ? rawUrl : `http://${rawUrl}`;
    let parsed = null;
    try {
      parsed = new URL(withProtocol);
    } catch (_error) {
      throw new Error('GROK2API 地址格式无效，请检查配置。');
    }
    if (!/^https?:$/.test(parsed.protocol)) {
      throw new Error('GROK2API 地址只支持 http 或 https。');
    }
    return parsed.origin;
  }

  function buildChenymeLoginUrl(value = '') {
    return `${normalizeChenymeGrok2ApiBaseUrl(value)}${LOGIN_PATH}`;
  }

  function buildChenymeWebImportUrl(value = '') {
    return `${normalizeChenymeGrok2ApiBaseUrl(value)}${WEB_IMPORT_PATH}`;
  }

  function readGrokRuntime(state = {}) {
    return grokStateApi?.ensureRuntimeState
      ? grokStateApi.ensureRuntimeState(state)
      : (isPlainObject(state?.runtimeState?.flowState?.grok)
        ? state.runtimeState.flowState.grok
        : (isPlainObject(state?.flowState?.grok) ? state.flowState.grok : {}));
  }

  function buildCanonicalRuntimePatch(currentState = {}, nextRuntimeState = {}) {
    if (typeof grokStateApi?.buildRuntimeStatePatch === 'function') {
      return grokStateApi.buildRuntimeStatePatch(currentState, nextRuntimeState);
    }
    const baseRuntimeState = isPlainObject(currentState?.runtimeState)
      ? cloneValue(currentState.runtimeState)
      : {};
    const baseFlowState = isPlainObject(baseRuntimeState.flowState)
      ? cloneValue(baseRuntimeState.flowState)
      : {};
    return {
      runtimeState: {
        ...baseRuntimeState,
        flowState: {
          ...baseFlowState,
          grok: deepMerge(readGrokRuntime(currentState), nextRuntimeState),
        },
      },
    };
  }

  function mergeRuntimePatch(currentState = {}, patch = {}) {
    return buildCanonicalRuntimePatch(
      currentState,
      deepMerge(readGrokRuntime(currentState), patch)
    );
  }

  function resolveChenymeGrok2ApiConfig(state = {}) {
    const nestedConfig = state?.settingsState?.flows?.grok?.targets?.['chenyme-grok2api'] || {};
    return {
      baseUrl: cleanString(
        nestedConfig.baseUrl
        || state?.chenymeGrok2ApiUrl
        || ''
      ),
      username: cleanString(
        nestedConfig.username
        || state?.chenymeGrok2ApiUsername
        || ''
      ),
      password: cleanString(
        nestedConfig.password
        ?? state?.chenymeGrok2ApiPassword
        ?? ''
      ),
    };
  }

  function resolveGrokSsoCookie(state = {}) {
    const runtimeState = readGrokRuntime(state);
    return cleanString(runtimeState?.sso?.currentCookie || state?.grokSsoCookie);
  }

  function parseSseEvents(text = '') {
    const events = [];
    let eventName = '';
    const dataLines = [];

    function flush() {
      if (!eventName && dataLines.length === 0) {
        return;
      }
      const dataText = dataLines.join('\n');
      let data = dataText;
      try {
        data = dataText ? JSON.parse(dataText) : null;
      } catch (_error) {
        data = dataText;
      }
      events.push({
        event: eventName || 'message',
        data,
      });
      eventName = '';
      dataLines.length = 0;
    }

    String(text || '').split(/\r?\n/).forEach((line) => {
      if (!line) {
        flush();
        return;
      }
      if (line.startsWith(':')) {
        return;
      }
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
        return;
      }
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    });
    flush();
    return events;
  }

  function extractAccessToken(loginJson = {}) {
    const nested = isPlainObject(loginJson?.data) ? loginJson.data : loginJson;
    const tokens = isPlainObject(nested?.tokens) ? nested.tokens : {};
    return cleanString(
      tokens.accessToken
      || tokens.access_token
      || nested?.accessToken
      || nested?.access_token
      || ''
    );
  }

  function summarizeImportResult(payload = {}) {
    const created = Math.max(0, Number(payload?.created) || 0);
    const updated = Math.max(0, Number(payload?.updated) || 0);
    const skipped = Math.max(0, Number(payload?.skipped) || 0);
    const synced = Math.max(0, Number(payload?.synced) || 0);
    const syncFailed = Math.max(0, Number(payload?.syncFailed) || 0);
    return {
      created,
      updated,
      skipped,
      synced,
      syncFailed,
      accepted: created + updated + skipped,
      message: `新增 ${created} 个，更新 ${updated} 个，跳过 ${skipped} 个`,
    };
  }

  async function loginChenymeGrok2Api(baseUrl, username, password, fetchImpl, options = {}) {
    const loginUrl = buildChenymeLoginUrl(baseUrl);
    const normalizedUsername = cleanString(username);
    const normalizedPassword = cleanString(password);
    if (!normalizedUsername) {
      throw new Error('缺少 GROK2API 管理员用户名。');
    }
    if (!normalizedPassword) {
      throw new Error('缺少 GROK2API 管理员密码。');
    }
    const sensitiveValues = [normalizedUsername, normalizedPassword];
    const timeoutMs = Math.max(1, Number(options?.timeoutMs) || DEFAULT_REQUEST_TIMEOUT_MS);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    let response = null;
    try {
      response = await fetchImpl(loginUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          username: normalizedUsername,
          password: normalizedPassword,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error(`GROK2API 登录超时（${Math.ceil(timeoutMs / 1000)} 秒）。`);
      }
      const message = sanitizeSensitiveMessage(getErrorMessage(error), sensitiveValues);
      throw new Error(`GROK2API 登录失败：${message}`);
    } finally {
      clearTimeout(timeoutId);
    }

    const body = await readResponse(response);
    if (!response.ok) {
      const message = readChenymeErrorMessage(
        body,
        response.statusText || `HTTP ${response.status}`,
        sensitiveValues
      );
      throw new Error(`GROK2API 登录失败：${message}`);
    }

    const accessToken = extractAccessToken(body.json);
    if (!accessToken) {
      throw new Error('GROK2API 登录失败：服务端未返回 accessToken。');
    }
    return {
      accessToken,
      loginUrl,
    };
  }

  async function importWebSsoToChenymeGrok2Api(baseUrl, accessToken, ssoCookie, fetchImpl, options = {}) {
    const importUrl = buildChenymeWebImportUrl(baseUrl);
    const normalizedToken = cleanString(accessToken);
    const normalizedSso = cleanString(ssoCookie);
    if (!normalizedToken) {
      throw new Error('缺少 GROK2API accessToken。');
    }
    if (!normalizedSso) {
      throw new Error('缺少 Grok SSO Cookie，请先完成 SSO 提取步骤。');
    }
    const sensitiveValues = [normalizedToken, normalizedSso];
    const timeoutMs = Math.max(1, Number(options?.timeoutMs) || DEFAULT_REQUEST_TIMEOUT_MS);
    const formData = new FormData();
    formData.append(
      'file',
      new Blob([normalizedSso], { type: 'text/plain' }),
      SSO_UPLOAD_FILENAME
    );

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    let response = null;
    try {
      response = await fetchImpl(importUrl, {
        method: 'POST',
        headers: {
          Accept: 'text/event-stream, application/json',
          Authorization: `Bearer ${normalizedToken}`,
        },
        body: formData,
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error(`GROK2API 上传超时（${Math.ceil(timeoutMs / 1000)} 秒）。`);
      }
      const message = sanitizeSensitiveMessage(getErrorMessage(error), sensitiveValues);
      throw new Error(`GROK2API SSO 上传失败：${message}`);
    } finally {
      clearTimeout(timeoutId);
    }

    const body = await readResponse(response);
    if (!response.ok) {
      const message = readChenymeErrorMessage(
        body,
        response.statusText || `HTTP ${response.status}`,
        sensitiveValues
      );
      throw new Error(`GROK2API SSO 上传失败：${message}`);
    }

    const events = parseSseEvents(body.text);
    if (events.length > 0) {
      const errorEvent = [...events].reverse().find((entry) => entry.event === 'error');
      if (errorEvent) {
        const message = sanitizeSensitiveMessage(
          formatErrorValue(errorEvent.data?.message || errorEvent.data) || '导入失败。',
          sensitiveValues
        );
        throw new Error(`GROK2API SSO 上传失败：${message}`);
      }
      const completeEvent = [...events].reverse().find((entry) => entry.event === 'complete');
      if (completeEvent && isPlainObject(completeEvent.data)) {
        const summary = summarizeImportResult(completeEvent.data);
        if (summary.accepted < 1) {
          throw new Error('GROK2API SSO 上传失败：服务端未新增、更新或跳过任何账号。');
        }
        return {
          endpointUrl: importUrl,
          ...summary,
        };
      }
    }

    if (isPlainObject(body.json)) {
      const payload = isPlainObject(body.json.data) ? body.json.data : body.json;
      const summary = summarizeImportResult(payload);
      if (summary.accepted >= 1) {
        return {
          endpointUrl: importUrl,
          ...summary,
        };
      }
    }

    throw new Error('GROK2API SSO 上传失败：服务端返回了无效响应。');
  }

  async function uploadGrokSsoToChenymeGrok2Api(baseUrl, username, password, ssoCookie, fetchImpl, options = {}) {
    if (!cleanString(ssoCookie)) {
      throw new Error('缺少 Grok SSO Cookie，请先完成 SSO 提取步骤。');
    }
    const loginResult = await loginChenymeGrok2Api(baseUrl, username, password, fetchImpl, options);
    return importWebSsoToChenymeGrok2Api(
      baseUrl,
      loginResult.accessToken,
      ssoCookie,
      fetchImpl,
      options
    );
  }

  function createChenymeGrok2ApiPublisher(deps = {}) {
    const {
      addLog = async () => {},
      completeNodeFromBackground,
      fetchImpl = typeof fetch === 'function' ? fetch.bind(globalThis) : null,
      getState = async () => ({}),
      setState = async () => {},
    } = deps;

    if (typeof completeNodeFromBackground !== 'function') {
      throw new Error('Chenyme Grok2API publisher requires completeNodeFromBackground.');
    }
    if (typeof fetchImpl !== 'function') {
      throw new Error('Chenyme Grok2API publisher requires fetch support.');
    }

    async function log(message, level = 'info', nodeId = '') {
      await addLog(message, level, nodeId ? { nodeId } : {});
    }

    async function applyRuntimeState(currentState = {}, patch = {}) {
      const nextPatch = mergeRuntimePatch(currentState, patch);
      await setState(nextPatch);
      return nextPatch;
    }

    async function persistFailure(currentState = {}, message = '', targetUrl = '') {
      const uploadPatch = {
        targetId: 'chenyme-grok2api',
        status: 'error',
        uploadedAt: 0,
        message,
      };
      const normalizedTargetUrl = cleanString(targetUrl);
      if (normalizedTargetUrl) {
        uploadPatch.targetUrl = normalizedTargetUrl;
      }
      await setState(mergeRuntimePatch(currentState, {
        session: {
          lastError: message,
        },
        upload: uploadPatch,
      }));
    }

    async function executeGrokUploadSsoToChenymeGrok2Api(state = {}) {
      const nodeId = cleanString(state?.nodeId) || 'grok-upload-sso-to-chenyme-grok2api';
      const currentState = await getState();
      let failureTargetUrl = '';
      try {
        const targetConfig = resolveChenymeGrok2ApiConfig(currentState);
        const endpointUrl = buildChenymeWebImportUrl(targetConfig.baseUrl);
        failureTargetUrl = endpointUrl;
        if (!cleanString(targetConfig.username)) {
          throw new Error('缺少 GROK2API 管理员用户名。');
        }
        if (!cleanString(targetConfig.password)) {
          throw new Error('缺少 GROK2API 管理员密码。');
        }
        const ssoCookie = resolveGrokSsoCookie(currentState);
        if (!ssoCookie) {
          throw new Error('缺少 Grok SSO Cookie，请先完成 SSO 提取步骤。');
        }

        await applyRuntimeState(currentState, {
          session: {
            lastError: '',
          },
          upload: {
            targetId: 'chenyme-grok2api',
            status: 'uploading',
            uploadedAt: 0,
            message: '',
            targetUrl: endpointUrl,
          },
        });

        await log('正在上传 Grok SSO 到 GROK2API...', 'info', nodeId);
        const uploadResult = await uploadGrokSsoToChenymeGrok2Api(
          targetConfig.baseUrl,
          targetConfig.username,
          targetConfig.password,
          ssoCookie,
          fetchImpl
        );
        const payload = await applyRuntimeState(currentState, {
          session: {
            lastError: '',
          },
          upload: {
            targetId: 'chenyme-grok2api',
            status: 'uploaded',
            uploadedAt: Date.now(),
            message: uploadResult.message,
            targetUrl: uploadResult.endpointUrl,
          },
        });
        await log(`Grok SSO 已上传到 GROK2API，${uploadResult.message}。`, 'ok', nodeId);
        await completeNodeFromBackground(nodeId, payload);
      } catch (error) {
        const targetConfig = resolveChenymeGrok2ApiConfig(currentState);
        const message = sanitizeSensitiveMessage(getErrorMessage(error), [
          targetConfig.username,
          targetConfig.password,
          resolveGrokSsoCookie(currentState),
        ]);
        await persistFailure(currentState, message, failureTargetUrl);
        await log(message, 'error', nodeId);
        throw new Error(message);
      }
    }

    return {
      executeGrokUploadSsoToChenymeGrok2Api,
    };
  }

  return {
    buildChenymeLoginUrl,
    buildChenymeWebImportUrl,
    createChenymeGrok2ApiPublisher,
    extractAccessToken,
    normalizeChenymeGrok2ApiBaseUrl,
    parseSseEvents,
    sanitizeSensitiveMessage,
    summarizeImportResult,
    uploadGrokSsoToChenymeGrok2Api,
  };
});
