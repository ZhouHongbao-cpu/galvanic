import type { ApplicationDomain, WorkspacePermalinkState } from './types';

const PERMALINK_PREFIX = 'g1.';
const BASE64URL_REGEX = /^[A-Za-z0-9_-]+$/;

function fnv1aHex(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let b64: string;
  if (typeof Buffer !== 'undefined') {
    b64 = Buffer.from(bytes).toString('base64');
  } else {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    b64 = btoa(bin);
  }
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array | null {
  if (!b64url || !BASE64URL_REGEX.test(b64url)) {
    return null;
  }
  const mod = b64url.length % 4;
  if (mod === 1) return null;
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + (mod === 0 ? '' : '='.repeat(4 - mod));
  try {
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(padded, 'base64'));
    }
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function isValidDomain(val: unknown): val is ApplicationDomain {
  return val === 'vivisector' || val === 'requiem';
}

export function encodePermalink(state: WorkspacePermalinkState): string {
  const normalized: WorkspacePermalinkState = {
    domain: state.domain,
    specimenId: state.specimenId,
    ...(state.customCode !== undefined ? { customCode: state.customCode } : {}),
    surgicalMode: Boolean(state.surgicalMode),
    ...(state.chaosScenarioId !== undefined ? { chaosScenarioId: state.chaosScenarioId } : {}),
    ...(state.resilienceWards !== undefined ? { resilienceWards: Boolean(state.resilienceWards) } : {}),
    ...(state.faultIntensity !== undefined && Number.isFinite(state.faultIntensity)
      ? { faultIntensity: state.faultIntensity }
      : {}),
  };

  const json = JSON.stringify(normalized);
  const bytes = new TextEncoder().encode(json);
  const checksum = fnv1aHex(bytes);
  const encoded = bytesToBase64Url(bytes);
  return `#${PERMALINK_PREFIX}${checksum}.${encoded}`;
}

export function decodePermalink(rawHashOrToken: string): WorkspacePermalinkState | null {
  if (typeof rawHashOrToken !== 'string' || rawHashOrToken.length === 0) {
    return null;
  }
  const trimmed = rawHashOrToken.startsWith('#') ? rawHashOrToken.slice(1) : rawHashOrToken;
  if (!trimmed.startsWith(PERMALINK_PREFIX)) {
    return null;
  }

  const body = trimmed.slice(PERMALINK_PREFIX.length);
  const dotIdx = body.indexOf('.');
  if (dotIdx !== 8) {
    return null;
  }

  const expectedHex = body.slice(0, 8).toLowerCase();
  const payloadB64 = body.slice(9);
  if (!/^[0-9a-f]{8}$/.test(expectedHex) || payloadB64.length === 0) {
    return null;
  }

  const bytes = base64UrlToBytes(payloadB64);
  if (!bytes) return null;

  if (fnv1aHex(bytes) !== expectedHex) {
    return null;
  }

  try {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    if (!isValidDomain(parsed.domain) || typeof parsed.specimenId !== 'string') {
      return null;
    }
    if (typeof parsed.surgicalMode !== 'boolean') {
      return null;
    }
    if (parsed.customCode !== undefined && typeof parsed.customCode !== 'string') {
      return null;
    }
    if (parsed.chaosScenarioId !== undefined && typeof parsed.chaosScenarioId !== 'string') {
      return null;
    }
    if (parsed.resilienceWards !== undefined && typeof parsed.resilienceWards !== 'boolean') {
      return null;
    }
    if (
      parsed.faultIntensity !== undefined &&
      (typeof parsed.faultIntensity !== 'number' || !Number.isFinite(parsed.faultIntensity))
    ) {
      return null;
    }

    return {
      domain: parsed.domain,
      specimenId: parsed.specimenId,
      ...(parsed.customCode !== undefined ? { customCode: parsed.customCode } : {}),
      surgicalMode: parsed.surgicalMode,
      ...(parsed.chaosScenarioId !== undefined ? { chaosScenarioId: parsed.chaosScenarioId } : {}),
      ...(parsed.resilienceWards !== undefined ? { resilienceWards: parsed.resilienceWards } : {}),
      ...(parsed.faultIntensity !== undefined ? { faultIntensity: parsed.faultIntensity } : {}),
    };
  } catch {
    return null;
  }
}
