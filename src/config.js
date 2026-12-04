// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user from the `config_schema` of the manifest; the SDK
// fetches it (`gladys.getConfig()`) and notifies every change
// (`onConfigUpdated`). This module only provides the defaults and normalizes
// the received object, so the rest of the code never deals with `undefined`
// or with a boolean typed as a string.
// -----------------------------------------------------------------------------

import { isValidHost } from './yeti/client.js';

/** Languages of the feature names and of the texts the container produces. */
export const LANGUAGES = ['en', 'fr', 'de', 'es'];

/** At most this many Yetis: each one is read every 30 s. */
export const MAX_HOSTS = 10;

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  hosts: '',
  language: 'fr',
  allow_control: false,
};

/**
 * Merge the user config with the defaults, and fix the types.
 * @param {Record<string, unknown>} [raw] config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    hosts: String(raw.hosts ?? '').trim(),
    language: LANGUAGES.includes(raw.language) ? raw.language : DEFAULT_CONFIG.language,
    allow_control: raw.allow_control === true || raw.allow_control === 'true',
  };
}

/**
 * The addresses of the `hosts` field: separated by commas, semicolons or
 * spaces, `http://` and a trailing slash tolerated, duplicates removed.
 * @param {string} hosts
 * @returns {{ valid: string[], invalid: string[] }}
 */
export function parseHosts(hosts) {
  const valid = [];
  const invalid = [];
  for (const part of String(hosts ?? '').split(/[\s,;]+/)) {
    const host = part
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '');
    if (!host) {
      continue;
    }
    if (!isValidHost(host)) {
      invalid.push(host);
    } else if (!valid.includes(host) && valid.length < MAX_HOSTS) {
      valid.push(host);
    }
  }
  return { valid, invalid };
}
