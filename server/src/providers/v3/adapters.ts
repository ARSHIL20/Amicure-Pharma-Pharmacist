import { createHmac, randomUUID } from "node:crypto";
import {
  V3_FEATURE_DEPENDENCIES,
  V3_FEATURE_FLAGS,
  type V3FeatureFlag,
  type V3FeatureMode,
  type V3FeatureStatus,
  type V3LaunchLanguage,
  type V3OcrCandidate,
  detectPromptInjection,
  sanitizeUntrustedText,
} from "@amicure/shared";
import { isProduction, optionalEnv } from "../../config/env";
import { getStorageProvider, providerReadiness } from "../index";

/**
 * Amicure Pharma V3 — Development Adapters & External Dependency Boundary
 *
 * Notice: Because Admin V3 integration and external clinical vendor accounts (OCR, Whisper,
 * Indic TTS, Agora WebRTC certificates, ABDM ABHA, and dedicated FastAPI AI) are not
 * provisioned in this checkout, these adapters enforce strict production gating while
 * providing deterministic development/test behavior in non-production environments.
 */

export function getV3FeatureStatuses(): V3FeatureStatus[] {
  const prod = isProduction();
  const hasStorage = providerReadiness().find((p) => p.provider === "storage")?.registered ?? false;
  const hasOcr = Boolean(optionalEnv("V3_OCR_ENDPOINT"));
  const hasAi = Boolean(optionalEnv("V3_AI_ENDPOINT"));
  const hasWhisper = Boolean(optionalEnv("V3_WHISPER_ENDPOINT"));
  const hasVideo = Boolean(optionalEnv("AGORA_APP_ID") && optionalEnv("AGORA_APP_CERTIFICATE"));
  const hasAbha = Boolean(optionalEnv("ABHA_CLIENT_ID") && optionalEnv("ABHA_CLIENT_SECRET"));

  const modeFor = (flag: V3FeatureFlag): { mode: V3FeatureMode; available: boolean; reason?: string } => {
    if (flag === "FLAG_V3_ELDERLY_MODE") {
      return { mode: prod ? "production" : "dev_adapter", available: true };
    }
    if (prod) {
      // Production locks down any flag missing real verified dependencies.
      const configured =
        (flag === "FLAG_V3_OCR" && hasStorage && hasOcr) ||
        (flag === "FLAG_V3_ASSISTANT" && hasAi) ||
        (flag === "FLAG_V3_VOICE" && hasWhisper) ||
        (flag === "FLAG_V3_CONSULTATIONS" && hasVideo) ||
        (flag === "FLAG_V3_HEALTH_RECORDS" && hasStorage) ||
        (flag === "FLAG_V3_ABHA" && hasAbha);
      return configured
        ? { mode: "production", available: true }
        : {
            mode: "disabled",
            available: false,
            reason: `Disabled in production until verified dependencies exist: ${V3_FEATURE_DEPENDENCIES[flag]}`,
          };
    }

    if (flag === "FLAG_V3_ABHA" && hasAbha) {
      return { mode: "sandbox", available: true };
    }

    return {
      mode: "dev_adapter",
      available: true,
      reason: "Running behind non-production development adapter (no external clinical/vendor call).",
    };
  };

  return V3_FEATURE_FLAGS.map((flag) => {
    const status = modeFor(flag);
    return {
      flag,
      mode: status.mode,
      available: status.available,
      dependency: V3_FEATURE_DEPENDENCIES[flag],
      ...(status.reason ? { reason: status.reason } : {}),
    };
  });
}

// ─── Signed Private Download Tokens (never public URLs) ──────────────────────

const DEV_SIGNING_SECRET = "amicure-v3-dev-download-signing-secret";

function getSigningSecret(): string {
  return optionalEnv("V3_PRIVATE_LINK_SECRET") || optionalEnv("JWT_SECRET") || DEV_SIGNING_SECRET;
}

export interface SignedDownloadClaims {
  blobId: string;
  patientId: string;
  exp: number;
}

export function signPrivateDownloadToken(blobId: string, patientId: string, ttlSeconds = 300): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(JSON.stringify({ blobId, patientId, exp }), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyPrivateDownloadToken(token: string): SignedDownloadClaims | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SignedDownloadClaims;
    if (!parsed.blobId || !parsed.patientId || typeof parsed.exp !== "number") return null;
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hasProductionStorage(): boolean {
  try {
    getStorageProvider();
    return true;
  } catch {
    return false;
  }
}

// ─── OCR Development Adapter ─────────────────────────────────────────────────

export interface OcrExtractionInput {
  fileName: string;
  mimeType: string;
  ocrHintText?: string;
  catalogMedicines: Array<{
    id: string;
    name: string;
    genericName?: string;
    packSize?: string;
  }>;
}

export interface OcrExtractionOutcome {
  status: "SUCCEEDED" | "FAILED";
  failureReason: string | null;
  candidates: V3OcrCandidate[];
}

export function runV3OcrAdapter(input: OcrExtractionInput): OcrExtractionOutcome {
  const hint = sanitizeUntrustedText(input.ocrHintText ?? "");
  const lowerName = input.fileName.toLowerCase();

  if (lowerName.includes("unreadable") || lowerName.includes("corrupt") || /unreadable/i.test(hint)) {
    return {
      status: "FAILED",
      failureReason: "Image clarity was insufficient for automated OCR; manual pharmacist review remains available.",
      candidates: [],
    };
  }

  // If external OCR endpoint is absent in non-production, parse hint lines or filename deterministically.
  const rawLines = (hint || "Paracetamol 500mg Tablet 10")
    .split(/\r?\n|;/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, 10);

  const candidates: V3OcrCandidate[] = rawLines.map((line) => {
    const safeRaw = sanitizeUntrustedText(line);
    const tokens = safeRaw.toLowerCase().split(/\s+/);
    const matched = input.catalogMedicines.find((med) =>
      tokens.some((tok) => tok.length >= 4 && med.name.toLowerCase().includes(tok)),
    );
    const strengthMatch = safeRaw.match(/\b(\d+\s*(?:mg|ml|mcg|g|iu))\b/i);
    const formMatch = safeRaw.match(/\b(tablet|capsule|syrup|drops|cream|inhaler|injection)\b/i);
    const qtyMatch = safeRaw.match(/\b(?:qty|x)?\s*(\d{1,2})\b(?!\s*(?:mg|ml|mcg|g|iu))/i);
    const lowConfidence = lowerName.includes("blur") || /blur|unclear|\?/i.test(safeRaw) || !matched;

    return {
      candidateId: randomUUID(),
      rawText: safeRaw,
      matchedMedicineId: matched ? matched.id : null,
      matchedName: matched ? matched.name : null,
      strength: strengthMatch ? strengthMatch[1] : null,
      dosageForm: formMatch ? formMatch[1].toLowerCase() : null,
      unit: formMatch ? `${formMatch[1].toLowerCase()}(s)` : null,
      quantity: qtyMatch ? Math.max(1, Math.min(50, Number(qtyMatch[1]))) : null,
      confidence: lowConfidence ? 0.42 : 0.91,
      lowConfidence,
      unmatched: !matched,
      customerClarification: null,
    };
  });

  return {
    status: "SUCCEEDED",
    failureReason: null,
    candidates,
  };
}

// ─── Voice STT / TTS Adapter ─────────────────────────────────────────────────

export function checkVoiceProviderAvailability(locale: V3LaunchLanguage): {
  sttMode: "whisper" | "dev_fallback" | "unavailable";
  ttsMode: "indic_tts" | "browser_speech_fallback" | "unavailable";
} {
  if (isProduction()) {
    return {
      sttMode: optionalEnv("V3_WHISPER_ENDPOINT") ? "whisper" : "unavailable",
      ttsMode: optionalEnv("V3_INDIC_TTS_ENDPOINT") ? "indic_tts" : "unavailable",
    };
  }
  const hasWhisper = Boolean(optionalEnv("V3_WHISPER_ENDPOINT"));
  const hasIndicTts = Boolean(optionalEnv("V3_INDIC_TTS_ENDPOINT"));
  return {
    sttMode: hasWhisper ? "whisper" : "dev_fallback",
    ttsMode: hasIndicTts ? "indic_tts" : locale === "en" ? "browser_speech_fallback" : "unavailable",
  };
}

// ─── Video Consultation Session Token Adapter ────────────────────────────────

export function issueConsultationJoinToken(input: {
  consultationId: string;
  patientId: string;
  ttlSeconds?: number;
}): {
  providerAvailable: boolean;
  providerName: string;
  channelName: string | null;
  sessionToken: string | null;
  expiresAt: string;
  notice: string;
} {
  const ttl = input.ttlSeconds ?? 900;
  const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
  const appId = optionalEnv("AGORA_APP_ID");
  const cert = optionalEnv("AGORA_APP_CERTIFICATE");

  if (isProduction() && (!appId || !cert)) {
    return {
      providerAvailable: false,
      providerName: "unconfigured",
      channelName: null,
      sessionToken: null,
      expiresAt,
      notice: "Video consultation provider credentials are not configured in production.",
    };
  }

  const channelName = `amicure-consult-${input.consultationId}`;
  const signingKey = cert || "amicure-v3-dev-video-adapter";
  const payload = `${channelName}:${input.patientId}:${expiresAt}`;
  const token = createHmac("sha256", signingKey).update(payload).digest("hex");

  return {
    providerAvailable: true,
    providerName: appId && cert ? "agora-rtc" : "dev-webrtc-adapter",
    channelName,
    sessionToken: token,
    expiresAt,
    notice:
      appId && cert
        ? "Short-lived consultation token issued by server."
        : "Development video adapter session issued (recording is OFF by default; live Agora credentials not configured).",
  };
}

// ─── PII / Clinical Log Sanitizer ────────────────────────────────────────────

export function redactSensitiveFields<T extends Record<string, unknown>>(payload: T): Record<string, unknown> {
  const REDACT_KEYS = /token|secret|otp|abha|transcript|prescription|summary|medical|health|body|audio/i;
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    safe[key] = REDACT_KEYS.test(key) ? "[REDACTED]" : value;
  }
  return safe;
}

export function guardPromptSafety(rawInput: string): { sanitized: string; injectionDetected: boolean } {
  const injectionDetected = detectPromptInjection(rawInput);
  return {
    sanitized: sanitizeUntrustedText(rawInput),
    injectionDetected,
  };
}
