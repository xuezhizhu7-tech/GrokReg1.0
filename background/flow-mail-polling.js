(function attachBackgroundFlowMailPolling(root, factory) {
  root.MultiPageBackgroundFlowMailPolling = factory();
})(typeof self !== 'undefined' ? self : globalThis, function createBackgroundFlowMailPollingModule() {
  function normalizeProviderId(value = '') {
    return String(value ?? '').trim().toLowerCase();
  }

  function getMailPollingResponseTimeoutMs(payload = {}) {
    const maxAttempts = Math.max(1, Math.floor(Number(payload?.maxAttempts) || 1));
    const intervalMs = Math.max(1, Number(payload?.intervalMs) || 3000);
    return Math.max(45000, maxAttempts * intervalMs + 25000);
  }

  function resolveMailPollingTimeouts(_mail = {}, payload = {}) {
    const responseTimeoutMs = getMailPollingResponseTimeoutMs(payload);
    return {
      payload,
      responseTimeoutMs,
      timeoutMs: responseTimeoutMs,
    };
  }

  function createFlowMailPollingService(deps = {}) {
    const {
      addLog = async () => {},
      buildVerificationPollPayloadForNode = null,
      CLOUDFLARE_TEMP_EMAIL_PROVIDER = 'cloudflare-temp-email',
      CLOUD_MAIL_PROVIDER = 'cloudmail',
      getMailConfig = null,
      pollCloudflareTempEmailVerificationCode = null,
      pollCloudMailVerificationCode = null,
      throwIfStopped = () => {},
    } = deps;

    const providerHandlers = new Map([
      [normalizeProviderId(CLOUDFLARE_TEMP_EMAIL_PROVIDER), {
        label: 'Cloudflare Temp Email',
        poll: pollCloudflareTempEmailVerificationCode,
      }],
      [normalizeProviderId(CLOUD_MAIL_PROVIDER), {
        label: 'Cloud Mail',
        poll: pollCloudMailVerificationCode,
      }],
    ]);

    function assertPollResult(result, notFoundMessage) {
      if (result?.error) {
        throw new Error(result.error);
      }
      if (!result?.code) {
        throw new Error(notFoundMessage || '邮箱轮询结束，但未获取到验证码。');
      }
      return result;
    }

    async function pollFlowVerificationCode(options = {}) {
      const {
        actionLabel = '验证码',
        filterAfterTimestamp,
        flowId = '',
        logStep,
        logStepKey = '',
        missingCapabilityMessage = '当前验证码步骤缺少共享邮件轮询能力，无法继续执行。',
        nodeId = '',
        notFoundMessage = '',
        payloadOverrides = {},
        state = {},
        step = 0,
      } = options;

      if (typeof getMailConfig !== 'function') {
        throw new Error('当前验证码步骤缺少邮箱配置能力，无法继续执行。');
      }
      if (typeof buildVerificationPollPayloadForNode !== 'function') {
        throw new Error(missingCapabilityMessage);
      }

      const mail = getMailConfig(state);
      if (mail?.error) {
        throw new Error(mail.error);
      }

      const provider = providerHandlers.get(normalizeProviderId(mail?.provider));
      if (!provider || typeof provider.poll !== 'function') {
        throw new Error('仅支持 Cloudflare Temp Email 和 Cloud Mail 邮箱服务。');
      }

      const ruleState = flowId
        ? {
          ...state,
          activeFlowId: flowId,
          flowId,
        }
        : state;
      const nextOverrides = {
        ...(payloadOverrides || {}),
      };
      if (filterAfterTimestamp !== undefined) {
        nextOverrides.filterAfterTimestamp = filterAfterTimestamp;
      }

      const pollPayload = buildVerificationPollPayloadForNode(nodeId, ruleState, nextOverrides);
      const normalizedStep = Math.max(1, Math.floor(Number(pollPayload?.step || step) || 1));
      const logOptions = {};
      const normalizedLogStep = Math.floor(Number(logStep || normalizedStep) || 0);
      if (normalizedLogStep > 0) {
        logOptions.step = normalizedLogStep;
      }
      if (logStepKey || nodeId) {
        logOptions.stepKey = logStepKey || nodeId;
        logOptions.nodeId = nodeId || logStepKey;
      }

      throwIfStopped();
      await addLog(
        `步骤 ${normalizedStep}：正在通过 ${mail.label || provider.label} 轮询${actionLabel}...`,
        'info',
        logOptions
      );
      return assertPollResult(
        await provider.poll(normalizedStep, ruleState, pollPayload),
        notFoundMessage
      );
    }

    return {
      getMailPollingResponseTimeoutMs,
      pollFlowVerificationCode,
      resolveMailPollingTimeouts,
    };
  }

  return {
    createFlowMailPollingService,
    getMailPollingResponseTimeoutMs,
    resolveMailPollingTimeouts,
  };
});
