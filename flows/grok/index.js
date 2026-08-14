(function attachMultiPageGrokFlowDefinition(root, factory) {
  root.MultiPageGrokFlowDefinition = factory();
})(typeof self !== 'undefined' ? self : globalThis, function createMultiPageGrokFlowDefinition() {
  function freezeDeep(entry) {
    if (!entry || typeof entry !== 'object' || Object.isFrozen(entry)) {
      return entry;
    }
    Object.getOwnPropertyNames(entry).forEach((key) => {
      freezeDeep(entry[key]);
    });
    return Object.freeze(entry);
  }

  const VALUE = freezeDeep({
    id: 'grok',
    label: 'Grok / xAI',
    services: [
      'account',
      'email',
    ],
    capabilities: {
      supportsEmailSignup: true,
      supportsPhoneSignup: false,
      supportsPhoneVerificationSettings: false,
      supportsPlusMode: false,
      supportsContributionMode: false,
      supportsAccountContribution: false,
      supportsOpenAiOAuthContribution: false,
      contributionAdapterIds: [],
      supportedTargetIds: ['chenyme-grok2api', 'sub2api'],
      canSwitchFlow: false,
      stepDefinitionMode: 'grok',
      targetSelectorLabel: '来源',
    },
    baseGroups: ['grok-runtime-status', 'shared-auto-run'],
    targets: {
      'chenyme-grok2api': {
        id: 'chenyme-grok2api',
        label: 'GROK2API',
        groups: [
          'grok-target-chenyme-grok2api',
        ],
        defaultState: {
          baseUrl: '',
          username: '',
          password: '',
        },
      },
      sub2api: {
        id: 'sub2api',
        label: 'SUB2API',
        groups: [
          'grok-target-sub2api',
        ],
        defaultState: {
          sub2apiUrl: '',
          sub2apiEmail: '',
          sub2apiPassword: '',
          sub2apiGroupName: '',
          sub2apiGroupNames: [],
          sub2apiAccountPriority: 1,
          sub2apiDefaultProxyName: '',
        },
      },
    },
    publicationTargets: {},
    runtimeSources: {
      'grok-sub2api-oauth-page': {
        flowId: 'grok',
        kind: 'oauth-page',
        label: 'Grok SUB2API OAuth 授权页',
        readyPolicy: 'top-frame-only',
        family: 'grok-sub2api-oauth-page-family',
        driverId: 'flows/grok/content/sub2api-oauth-page',
        cleanupScopes: [],
        detectionMatchers: [
          {
            hostnames: ['auth.x.ai'],
            pathPrefixes: ['/oauth2/'],
          },
        ],
        familyMatchers: [
          {
            hostnames: ['auth.x.ai'],
            pathPrefixes: ['/oauth2/'],
          },
        ],
      },
      'grok-register-page': {
        flowId: 'grok',
        kind: 'flow-page',
        label: 'Grok 注册页',
        readyPolicy: 'top-frame-only',
        family: 'grok-register-page-family',
        driverId: 'flows/grok/content/register-page',
        cleanupScopes: [],
        detectionMatchers: [
          {
            hostnames: [
              'accounts.x.ai',
              'x.ai',
              'grok.com',
            ],
            hostnameEndsWith: [
              '.x.ai',
              '.grok.com',
            ],
            matchMode: 'any',
          },
        ],
        familyMatchers: [
          {
            hostnames: [
              'accounts.x.ai',
              'x.ai',
              'grok.com',
            ],
            hostnameEndsWith: [
              '.x.ai',
              '.grok.com',
            ],
            matchMode: 'any',
          },
        ],
      },
    },
    driverDefinitions: {
      'flows/grok/content/register-page': {
        sourceId: 'grok-register-page',
        commands: [
          'grok-open-signup-page',
          'grok-submit-email',
          'grok-submit-verification-code',
          'grok-submit-profile',
          'grok-extract-sso-cookie',
        ],
      },
      'flows/grok/background/register-runner': {
        sourceId: 'grok-register-page',
        commands: [
          'grok-open-signup-page',
          'grok-submit-email',
          'grok-submit-verification-code',
          'grok-submit-profile',
          'grok-extract-sso-cookie',
        ],
      },
      'flows/grok/background/publisher-chenyme-grok2api': {
        sourceId: 'grok-chenyme-grok2api',
        commands: [
          'grok-upload-sso-to-chenyme-grok2api',
        ],
      },
      'flows/grok/background/sub2api-oauth-runner': {
        sourceId: 'grok-sub2api-oauth-page',
        commands: [
          'grok-start-sub2api-oauth',
          'grok-complete-sub2api-oauth',
        ],
      },
      'flows/grok/content/sub2api-oauth-page': {
        sourceId: 'grok-sub2api-oauth-page',
        commands: [
          'grok-start-sub2api-oauth',
          'grok-complete-sub2api-oauth',
        ],
      },
    },
    defaultTargetId: 'chenyme-grok2api',
    settingsDefaults: {
      targets: {
        'chenyme-grok2api': {
          baseUrl: '',
          username: '',
          password: '',
        },
        sub2api: {
          sub2apiUrl: '',
          sub2apiEmail: '',
          sub2apiPassword: '',
          sub2apiGroupName: '',
          sub2apiGroupNames: [],
          sub2apiAccountPriority: 1,
          sub2apiDefaultProxyName: '',
        },
      },
      autoRun: {
        stepExecutionRange: {
          enabled: false,
          fromStep: 1,
          toStep: 6,
        },
      },
    },
    settingsGroups: {
      'grok-target-chenyme-grok2api': {
        id: 'grok-target-chenyme-grok2api',
        label: 'GROK2API',
        rowIds: [
          'row-chenyme-grok2api-url',
          'row-chenyme-grok2api-username',
          'row-chenyme-grok2api-password',
        ],
      },
      'grok-target-sub2api': {
        id: 'grok-target-sub2api',
        label: 'SUB2API',
        rowIds: [
          'row-sub2api-url',
          'row-sub2api-email',
          'row-sub2api-password',
          'row-grok-sub2api-group',
        ],
      },
      'grok-runtime-status': {
        id: 'grok-runtime-status',
        label: 'Grok 运行态',
        rowIds: [
          'row-grok-sso-status',
          'row-grok-sso-settings',
        ],
      },
    },
    sourceAliases: {},
  });

  return VALUE;
});
