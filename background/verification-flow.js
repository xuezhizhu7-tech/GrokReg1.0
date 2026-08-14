(function attachBackgroundVerificationFlow(root, factory) {
  root.MultiPageBackgroundVerificationFlow = factory();
})(typeof self !== 'undefined' ? self : globalThis, function createBackgroundVerificationFlowModule() {
  function createVerificationFlowHelpers(deps = {}) {
    const {
      addLog = async () => {},
      buildVerificationPollPayload: externalBuildVerificationPollPayload = null,
      chrome = {},
      CLOUDFLARE_TEMP_EMAIL_PROVIDER = 'cloudflare-temp-email',
      CLOUD_MAIL_PROVIDER = 'cloudmail',
      completeNodeFromBackground = async () => {},
      getNodeIdByStepForState = null,
      getState = async () => ({}),
      getTabId = async () => null,
      isStopError = () => false,
      pollCloudflareTempEmailVerificationCode = null,
      pollCloudMailVerificationCode = null,
      sendToContentScript = null,
      sendToContentScriptResilient = null,
      setNodeStatus = async () => {},
      setState = async () => {},
      sleepWithStop = async () => {},
      throwIfStopped = () => {},
      VERIFICATION_POLL_MAX_ROUNDS = 5,
    } = deps;

    function getVerificationCodeStateKey(step) {
      return Number(step) === 4 ? 'lastSignupCode' : 'lastLoginCode';
    }

    function getVerificationCodeLabel(step) {
      return Number(step) === 4 ? '注册' : '登录';
    }

    function getCompletionStep(step, options = {}) {
      const completionStep = Number(options.completionStep);
      return Number.isFinite(completionStep) && completionStep > 0 ? completionStep : Number(step);
    }

    function normalizeResendCount(value, fallback = 0) {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) {
        return Math.max(0, Math.floor(Number(fallback) || 0));
      }
      return Math.max(0, Math.floor(numeric));
    }

    async function getNodeIdForStep(step) {
      const state = await getState();
      return typeof getNodeIdByStepForState === 'function'
        ? String(getNodeIdByStepForState(step, state) || '').trim()
        : '';
    }

    async function getRemainingTimeMs(step, options = {}, actionLabel = '') {
      if (typeof options.getRemainingTimeMs !== 'function') {
        return null;
      }
      const value = Number(await options.getRemainingTimeMs({ step, actionLabel }));
      return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : null;
    }

    async function getResponseTimeoutMs(step, options = {}, fallbackMs = 30000, actionLabel = '') {
      const fallback = Math.max(1000, Number(fallbackMs) || 30000);
      if (options.disableTimeBudgetCap) {
        return fallback;
      }
      const remainingMs = await getRemainingTimeMs(step, options, actionLabel);
      return remainingMs === null ? fallback : Math.max(1000, Math.min(fallback, remainingMs));
    }

    function getVerificationPollPayload(step, state = {}, overrides = {}) {
      if (typeof externalBuildVerificationPollPayload === 'function') {
        return externalBuildVerificationPollPayload(step, state, overrides);
      }
      const normalizedStep = Number(step) === 4 ? 4 : 8;
      const requestedAt = normalizedStep === 4
        ? state.signupVerificationRequestedAt
        : state.loginVerificationRequestedAt;
      return {
        flowId: String(state.activeFlowId || state.flowId || '').trim(),
        step: normalizedStep,
        filterAfterTimestamp: Math.max(0, Number(requestedAt || state.lastEmailTimestamp) || 0),
        senderFilters: [],
        subjectFilters: [],
        requiredKeywords: [],
        codePatterns: [],
        targetEmail: normalizedStep === 4
          ? String(state.email || '').trim()
          : String(state.step8VerificationTargetEmail || state.email || '').trim(),
        targetEmailHints: [],
        maxAttempts: 5,
        intervalMs: 3000,
        ...overrides,
      };
    }

    async function requestVerificationCodeResend(step, options = {}) {
      throwIfStopped();
      const tabId = await getTabId('openai-auth');
      if (!tabId) {
        throw new Error('认证页面标签页已关闭，无法重新请求验证码。');
      }
      throwIfStopped();
      if (typeof chrome.tabs?.update === 'function') {
        await chrome.tabs.update(tabId, { active: true });
      }
      throwIfStopped();
      if (typeof sendToContentScript !== 'function') {
        throw new Error('认证页面通信能力未加载，无法重新请求验证码。');
      }
      const result = await sendToContentScript('openai-auth', {
        type: 'RESEND_VERIFICATION_CODE',
        step,
        source: 'background',
        payload: {},
      }, {
        responseTimeoutMs: await getResponseTimeoutMs(
          step,
          options,
          30000,
          `重新发送${getVerificationCodeLabel(step)}验证码`
        ),
      });
      throwIfStopped();
      if (result?.error) {
        throw new Error(result.error);
      }
      const requestedAt = Date.now();
      await setState(Number(step) === 4
        ? { signupVerificationRequestedAt: requestedAt }
        : { loginVerificationRequestedAt: requestedAt });
      await addLog(`步骤 ${step}：已请求新的${getVerificationCodeLabel(step)}验证码。`, 'warn');
      return requestedAt;
    }

    function getProviderPoller(mail = {}) {
      const provider = String(mail.provider || '').trim().toLowerCase();
      if (provider === CLOUDFLARE_TEMP_EMAIL_PROVIDER) {
        return pollCloudflareTempEmailVerificationCode;
      }
      if (provider === CLOUD_MAIL_PROVIDER) {
        return pollCloudMailVerificationCode;
      }
      return null;
    }

    async function pollFreshVerificationCode(step, state, mail, pollOverrides = {}) {
      throwIfStopped();
      const poller = getProviderPoller(mail);
      if (typeof poller !== 'function') {
        throw new Error('仅支持 Cloudflare Temp Email 和 Cloud Mail 邮箱服务。');
      }
      const payload = getVerificationPollPayload(step, state, pollOverrides);
      if (!pollOverrides.disableTimeBudgetCap) {
        const remainingMs = await getRemainingTimeMs(step, pollOverrides, `轮询${getVerificationCodeLabel(step)}验证码邮箱`);
        if (remainingMs !== null) {
          const intervalMs = Math.max(1, Number(payload.intervalMs) || 3000);
          payload.maxAttempts = Math.max(1, Math.min(
            Math.max(1, Math.floor(Number(payload.maxAttempts) || 1)),
            Math.max(1, Math.floor(remainingMs / intervalMs))
          ));
        }
      }
      try {
        const result = await poller(step, state, payload);
        throwIfStopped();
        if (result?.error) {
          throw new Error(result.error);
        }
        if (!result?.code) {
          throw new Error(`步骤 ${step}：无法获取新的${getVerificationCodeLabel(step)}验证码。`);
        }
        return result;
      } catch (error) {
        if (isStopError(error)) {
          throw error;
        }
        throw error;
      }
    }

    async function pollFreshVerificationCodeWithResendInterval(step, state, mail, pollOverrides = {}) {
      const maxResendRequests = normalizeResendCount(
        pollOverrides.maxResendRequests,
        Math.max(0, Number(VERIFICATION_POLL_MAX_ROUNDS) - 1)
      );
      let remainingResendRequests = maxResendRequests;
      let lastResendAt = Math.max(0, Number(pollOverrides.lastResendAt) || 0);
      let lastError = null;
      while (true) {
        throwIfStopped();
        try {
          const result = await pollFreshVerificationCode(step, state, mail, {
            ...pollOverrides,
            filterAfterTimestamp: pollOverrides.filterAfterTimestamp ?? lastResendAt,
          });
          return {
            ...result,
            lastResendAt,
            remainingResendRequests,
          };
        } catch (error) {
          if (isStopError(error)) {
            throw error;
          }
          lastError = error;
          if (remainingResendRequests <= 0) {
            break;
          }
          lastResendAt = await requestVerificationCodeResend(step, pollOverrides);
          remainingResendRequests -= 1;
          if (typeof pollOverrides.onResendRequestedAt === 'function') {
            await pollOverrides.onResendRequestedAt(lastResendAt);
          }
          const intervalMs = Math.max(0, Number(pollOverrides.resendIntervalMs) || 0);
          if (intervalMs > 0) {
            await sleepWithStop(intervalMs);
          }
        }
      }
      throw lastError || new Error(`步骤 ${step}：无法获取新的${getVerificationCodeLabel(step)}验证码。`);
    }

    async function submitVerificationCode(step, code, options = {}) {
      throwIfStopped();
      const tabId = await getTabId('openai-auth');
      if (!tabId) {
        throw new Error('认证页面标签页已关闭，无法填写验证码。');
      }
      if (typeof chrome.tabs?.update === 'function') {
        await chrome.tabs.update(tabId, { active: true });
      }
      const completionStep = getCompletionStep(step, options);
      const nodeId = await getNodeIdForStep(completionStep);
      const message = {
        type: 'FILL_CODE',
        step,
        source: 'background',
        payload: {
          code,
          ...(nodeId ? { nodeId } : {}),
          ...(Number(step) === 4 && options.signupProfile ? { signupProfile: options.signupProfile } : {}),
        },
      };
      const responseTimeoutMs = await getResponseTimeoutMs(
        step,
        options,
        Number(step) === 7 ? 45000 : 30000,
        `填写${getVerificationCodeLabel(step)}验证码`
      );
      const sender = typeof sendToContentScriptResilient === 'function'
        ? sendToContentScriptResilient
        : sendToContentScript;
      if (typeof sender !== 'function') {
        throw new Error('认证页面通信能力未加载，无法填写验证码。');
      }
      const result = await sender('openai-auth', message, {
        timeoutMs: responseTimeoutMs + 15000,
        responseTimeoutMs,
        retryDelayMs: 700,
        logMessage: '认证页正在切换，等待页面重新就绪后继续确认验证码提交结果...',
        logStep: completionStep,
        logStepKey: Number(step) === 4 ? 'fetch-signup-code' : 'fetch-login-code',
      });
      throwIfStopped();
      if (result?.error) {
        throw new Error(result.error);
      }
      return result || {};
    }

    async function resolveVerificationStep(step, state, mail, options = {}) {
      const completionStep = getCompletionStep(step, options);
      const completionNodeId = await getNodeIdForStep(completionStep);
      if (!completionNodeId) {
        throw new Error(`步骤 ${completionStep} 未映射到验证码节点。`);
      }
      const stateKey = getVerificationCodeStateKey(step);
      const rejectedCodes = new Set();
      if (state?.[stateKey]) {
        rejectedCodes.add(state[stateKey]);
      }
      let remainingResendRequests = normalizeResendCount(
        options.maxResendRequests,
        Math.max(0, Number(VERIFICATION_POLL_MAX_ROUNDS) - 1)
      );
      let filterAfterTimestamp = options.filterAfterTimestamp;
      if (options.requestFreshCodeFirst && remainingResendRequests > 0) {
        try {
          filterAfterTimestamp = await requestVerificationCodeResend(step, options);
          remainingResendRequests -= 1;
          if (typeof options.onResendRequestedAt === 'function') {
            await options.onResendRequestedAt(filterAfterTimestamp);
          }
        } catch (error) {
          if (isStopError(error)) {
            throw error;
          }
          await addLog(`步骤 ${step}：首次重新获取验证码失败：${error.message}，将继续轮询邮箱。`, 'warn');
        }
      }

      const maxSubmitAttempts = 15;
      for (let attempt = 1; attempt <= maxSubmitAttempts; attempt += 1) {
        const result = await pollFreshVerificationCode(step, state, mail, {
          ...options,
          excludeCodes: [...rejectedCodes],
          filterAfterTimestamp,
        });
        throwIfStopped();
        await addLog(`步骤 ${step}：已获取${getVerificationCodeLabel(step)}验证码：${result.code}`);
        if (typeof options.beforeSubmit === 'function') {
          await options.beforeSubmit(result, {
            attempt,
            rejectedCodes: new Set(rejectedCodes),
            filterAfterTimestamp,
          });
        }
        throwIfStopped();
        const submitResult = await submitVerificationCode(step, result.code, options);
        if (submitResult.invalidCode) {
          rejectedCodes.add(result.code);
          await addLog(`步骤 ${step}：验证码被页面拒绝：${submitResult.errorText || result.code}`, 'warn');
          if (attempt >= maxSubmitAttempts) {
            throw new Error(`步骤 ${step}：验证码连续失败，已达到 ${maxSubmitAttempts} 次重试上限。`);
          }
          if (remainingResendRequests > 0) {
            filterAfterTimestamp = await requestVerificationCodeResend(step, options);
            remainingResendRequests -= 1;
          }
          continue;
        }
        await setState({
          lastEmailTimestamp: result.emailTimestamp,
          [stateKey]: result.code,
        });
        await completeNodeFromBackground(completionNodeId, {
          emailTimestamp: result.emailTimestamp,
          code: result.code,
          phoneVerificationRequired: Boolean(submitResult.addPhonePage),
          ...(Number(step) === 4 && submitResult.skipProfileStep ? { skipProfileStep: true } : {}),
          ...(Number(step) === 4 && submitResult.skipRegistrationWaitStep ? { skipRegistrationWaitStep: true } : {}),
          ...(Number(step) === 4 && submitResult.skipProfileStepReason
            ? { skipProfileStepReason: submitResult.skipProfileStepReason }
            : {}),
        });
        return {
          phoneVerificationRequired: Boolean(submitResult.addPhonePage),
          url: submitResult.url || '',
        };
      }
      throw new Error(`步骤 ${step}：验证码提交失败。`);
    }

    async function confirmCustomVerificationStepBypass(step, options = {}) {
      const completionStep = getCompletionStep(step, options);
      const nodeId = await getNodeIdForStep(completionStep);
      if (nodeId) {
        await setNodeStatus(nodeId, 'skipped');
      }
      throw new Error('仅支持 Cloudflare Temp Email 和 Cloud Mail 邮箱服务。');
    }

    return {
      confirmCustomVerificationStepBypass,
      getVerificationCodeLabel,
      getVerificationCodeStateKey,
      getVerificationPollPayload,
      pollFreshVerificationCode,
      pollFreshVerificationCodeWithResendInterval,
      requestVerificationCodeResend,
      resolveVerificationStep,
      submitVerificationCode,
    };
  }

  return {
    createVerificationFlowHelpers,
  };
});
