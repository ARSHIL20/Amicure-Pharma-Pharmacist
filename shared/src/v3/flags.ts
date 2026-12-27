import { z } from "zod";

/**
 * Amicure Pharma V3 Shared Contract — Development Adapter Layer
 *
 * Notice: The PDF specifies Admin V3 integration as the canonical owner of the initial
 * shared V3 contract and migrations. Because the Admin V3 foundation does not yet exist in
 * this repository, this module acts as an explicitly labelled additive development contract
 * (`V3_CONTRACT_VERSION`) and dependency ledger without colliding with V2 schemas.
 */

export const V3_CONTRACT_VERSION = "v3-dev-adapter-0.1" as const;

export const V3LaunchLanguageSchema = z.enum(["en", "hi", "bn", "ta", "te"]);
export type V3LaunchLanguage = z.infer<typeof V3LaunchLanguageSchema>;
export const V3_LAUNCH_LANGUAGES = V3LaunchLanguageSchema.options;

export const V3_LANGUAGE_LABELS: Record<V3LaunchLanguage, string> = {
  en: "English",
  hi: "हिन्दी (Hindi)",
  bn: "বাংলা (Bengali)",
  ta: "தமிழ் (Tamil)",
  te: "తెలుగు (Telugu)",
};

export const V3FeatureFlagSchema = z.enum([
  "FLAG_V3_OCR",
  "FLAG_V3_ASSISTANT",
  "FLAG_V3_VOICE",
  "FLAG_V3_ELDERLY_MODE",
  "FLAG_V3_PHARMACIST_CHAT",
  "FLAG_V3_CONSULTATIONS",
  "FLAG_V3_HEALTH_RECORDS",
  "FLAG_V3_ABHA",
]);
export type V3FeatureFlag = z.infer<typeof V3FeatureFlagSchema>;
export const V3_FEATURE_FLAGS = V3FeatureFlagSchema.options;

export const V3FeatureModeSchema = z.enum([
  "disabled",
  "dev_adapter",
  "sandbox",
  "production",
]);
export type V3FeatureMode = z.infer<typeof V3FeatureModeSchema>;

export const V3FeatureStatusSchema = z.object({
  flag: V3FeatureFlagSchema,
  mode: V3FeatureModeSchema,
  available: z.boolean(),
  dependency: z.string(),
  reason: z.string().optional(),
});
export type V3FeatureStatus = z.infer<typeof V3FeatureStatusSchema>;

export const V3_FEATURE_DEPENDENCIES: Record<V3FeatureFlag, string> = {
  FLAG_V3_OCR:
    "Admin V3 contract + private object storage (B3) + licensed/managed OCR provider (V3_OCR_ENDPOINT)",
  FLAG_V3_ASSISTANT:
    "Clinically reviewed KnowledgeDocument corpus + private LLM/retrieval endpoint (V3_AI_ENDPOINT) + pharmacist handoff SLA",
  FLAG_V3_VOICE:
    "Backend Whisper STT (V3_WHISPER_ENDPOINT) + Indic TTS (V3_INDIC_TTS_ENDPOINT) per launch locale",
  FLAG_V3_ELDERLY_MODE:
    "Accessibility preference UI only (no external clinical dependency)",
  FLAG_V3_PHARMACIST_CHAT:
    "Pharmacist V3 portal chat console + assignment directory (currently CONTRACT_ONLY)",
  FLAG_V3_CONSULTATIONS:
    "Admin doctor credential verification + Agora/WebRTC server credentials + external doctor workspace",
  FLAG_V3_HEALTH_RECORDS:
    "Admin retention/deletion policy sign-off + private encrypted storage (B3)",
  FLAG_V3_ABHA:
    "ABDM/ABHA sandbox/production client credentials (ABHA_CLIENT_ID / ABHA_CLIENT_SECRET) + HiU consent flow approval",
};
