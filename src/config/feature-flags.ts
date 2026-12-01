import type { Env } from "../env.d";

export interface FeatureFlags {
  statusDashboard: boolean;
  proxyGateway: boolean;
  autoTipDryRun: boolean;
  webhooks: boolean;
  embeds: boolean;
  reputation: boolean;
  badges: boolean;
  teams: boolean;
  advancedSearch: boolean;
  analytics: boolean;
  onboarding: boolean;
  i18n: boolean;
}

function parseBool(val: string | undefined, defaultValue: boolean): boolean {
  if (val === undefined) return defaultValue;
  return val.toLowerCase() === "true" || val === "1";
}

export function getFeatureFlags(env: Env): FeatureFlags {
  return {
    statusDashboard: parseBool(env.FEATURE_STATUS_DASHBOARD, true),
    proxyGateway: parseBool(env.FEATURE_PROXY_GATEWAY, true),
    autoTipDryRun: parseBool(env.FEATURE_AUTO_TIP_DRY_RUN, false),
    webhooks: parseBool(env.FEATURE_WEBHOOKS, true),
    embeds: parseBool(env.FEATURE_EMBEDS, true),
    reputation: parseBool(env.FEATURE_REPUTATION, true),
    badges: parseBool(env.FEATURE_BADGES, true),
    teams: parseBool(env.FEATURE_TEAMS, true),
    advancedSearch: parseBool(env.FEATURE_ADVANCED_SEARCH, true),
    analytics: parseBool(env.FEATURE_ANALYTICS, true),
    onboarding: parseBool(env.FEATURE_ONBOARDING, true),
    i18n: parseBool(env.FEATURE_I18N, true)
  };
}
