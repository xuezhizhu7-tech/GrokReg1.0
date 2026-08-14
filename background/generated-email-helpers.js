(function attachGeneratedEmailHelpers(root, factory) {
  root.MultiPageGeneratedEmailHelpers = factory(root);
})(typeof self !== 'undefined' ? self : globalThis, function createGeneratedEmailHelpersModule(root = globalThis) {
  function createGeneratedEmailHelpers(deps = {}) {
    const {
      addLog,
      buildCloudflareTempEmailEffectiveDomain,
      buildCloudflareTempEmailHeaders,
      fetch,
      getCloudflareTempEmailAddressFromResponse,
      getCloudflareTempEmailConfig,
      getState,
      joinCloudflareTempEmailUrl,
      normalizeCloudflareTempEmailAddress,
      persistRegistrationEmailState = null,
      buildNaturalEmailLocalPart = root.MultiPageEmailLocalPartHelpers?.buildNaturalEmailLocalPart,
      setEmailState,
      throwIfStopped,
    } = deps;

    async function persistResolvedEmailState(state, email, options = {}) {
      if (typeof persistRegistrationEmailState === 'function') {
        await persistRegistrationEmailState(state, email, options);
        return;
      }
      await setEmailState(email, options);
    }

    function generateCloudflareAliasLocalPart() {
      const letters = 'abcdefghijklmnopqrstuvwxyz';
      const digits = '0123456789';
      const chars = [];
      for (let index = 0; index < 6; index += 1) {
        chars.push(letters[Math.floor(Math.random() * letters.length)]);
      }
      for (let index = 0; index < 4; index += 1) {
        chars.push(digits[Math.floor(Math.random() * digits.length)]);
      }
      for (let index = chars.length - 1; index > 0; index -= 1) {
        const targetIndex = Math.floor(Math.random() * (index + 1));
        [chars[index], chars[targetIndex]] = [chars[targetIndex], chars[index]];
      }
      return chars.join('');
    }

    function buildDefaultCloudflareTempEmailLocalPart() {
      return typeof buildNaturalEmailLocalPart === 'function'
        ? buildNaturalEmailLocalPart()
        : generateCloudflareAliasLocalPart();
    }

    function ensureCloudflareTempEmailConfig(state, options = {}) {
      const {
        requireAdminAuth = false,
        requireDomain = false,
      } = options;
      const config = getCloudflareTempEmailConfig(state);
      if (!config.baseUrl) {
        throw new Error('Cloudflare Temp Email 服务地址为空或格式无效。');
      }
      if (requireAdminAuth && !config.adminAuth) {
        throw new Error('Cloudflare Temp Email 缺少 Admin Auth。');
      }
      if (requireDomain && !config.domain) {
        throw new Error('Cloudflare Temp Email 域名为空或格式无效。');
      }
      if (config.useFixedSubdomain && !config.effectiveDomain
        && typeof buildCloudflareTempEmailEffectiveDomain === 'function') {
        config.effectiveDomain = buildCloudflareTempEmailEffectiveDomain(config);
      }
      if (requireDomain && config.useFixedSubdomain && !config.effectiveDomain) {
        throw new Error('Cloudflare Temp Email 固定子域前缀为空或格式无效。');
      }
      return config;
    }

    async function requestCloudflareTempEmailJson(config, path, options = {}) {
      const {
        method = 'GET',
        payload,
        searchParams,
        timeoutMs = 20000,
      } = options;
      const url = new URL(joinCloudflareTempEmailUrl(config.baseUrl, path));
      if (searchParams && typeof searchParams === 'object') {
        for (const [key, value] of Object.entries(searchParams)) {
          if (value === undefined || value === null || value === '') continue;
          url.searchParams.set(key, String(value));
        }
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
      let response;
      try {
        response = await fetch(url.toString(), {
          method,
          headers: buildCloudflareTempEmailHeaders(config, {
            json: payload !== undefined,
          }),
          body: payload !== undefined ? JSON.stringify(payload) : undefined,
          signal: controller.signal,
        });
      } catch (error) {
        const message = error?.name === 'AbortError'
          ? `Cloudflare Temp Email 请求超时（>${Math.round(timeoutMs / 1000)} 秒）`
          : `Cloudflare Temp Email 请求失败：${error.message}`;
        throw new Error(message);
      } finally {
        clearTimeout(timeoutId);
      }

      const text = await response.text();
      let parsed;
      try {
        parsed = text ? JSON.parse(text) : {};
      } catch {
        parsed = text;
      }
      if (!response.ok) {
        const payloadError = typeof parsed === 'object' && parsed
          ? (parsed.message || parsed.error || parsed.msg)
          : '';
        throw new Error(`Cloudflare Temp Email 请求失败：${payloadError || text || `HTTP ${response.status}`}`);
      }
      return parsed;
    }

    async function fetchCloudflareTempEmailAddress(state, options = {}) {
      throwIfStopped();
      const latestState = state || await getState();
      const config = ensureCloudflareTempEmailConfig(latestState, {
        requireAdminAuth: true,
        requireDomain: true,
      });
      const requestedName = String(options.localPart || options.name || '').trim().toLowerCase()
        || buildDefaultCloudflareTempEmailLocalPart();
      const effectiveDomain = config.effectiveDomain || (
        typeof buildCloudflareTempEmailEffectiveDomain === 'function'
          ? buildCloudflareTempEmailEffectiveDomain(config)
          : config.domain
      );
      const result = await requestCloudflareTempEmailJson(config, '/admin/new_address', {
        method: 'POST',
        payload: {
          enablePrefix: false,
          enableRandomSubdomain: config.useFixedSubdomain ? false : Boolean(config.useRandomSubdomain),
          name: requestedName,
          domain: effectiveDomain,
        },
      });
      const address = normalizeCloudflareTempEmailAddress(getCloudflareTempEmailAddressFromResponse(result));
      if (!address) {
        throw new Error('Cloudflare Temp Email 未返回可用邮箱地址。');
      }

      await persistResolvedEmailState(latestState, address, {
        source: 'generated:cloudflare-temp-email',
        preserveAccountIdentity: Boolean(options.preserveAccountIdentity),
      });
      await addLog(`Cloudflare Temp Email：已生成 ${address}`, 'ok');
      return address;
    }

    return {
      buildDefaultCloudflareTempEmailLocalPart,
      ensureCloudflareTempEmailConfig,
      fetchCloudflareTempEmailAddress,
      fetchGeneratedEmail: fetchCloudflareTempEmailAddress,
      generateCloudflareAliasLocalPart,
      requestCloudflareTempEmailJson,
    };
  }

  return {
    createGeneratedEmailHelpers,
  };
});
