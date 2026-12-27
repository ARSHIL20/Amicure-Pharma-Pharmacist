import { z } from "zod";
import { MongoIdSchema } from "../v2/base";
import { V3LaunchLanguageSchema } from "./flags";

/**
 * V3 Voice Search, Indic TTS & Accessibility / Elderly Mode Contract.
 *
 * Ambiguous catalog matches require explicit user confirmation — similar sounding
 * names are never treated as equivalent medicines. Preference storage holds UI flags only
 * and must remain completely free of clinical data.
 */

export const V3_MAX_VOICE_AUDIO_BYTES = 1_500_000;
export const V3_MAX_VOICE_DURATION_SECONDS = 30;

export const V3VoiceTranscribeInputSchema = z.object({
  locale: V3LaunchLanguageSchema.default("en"),
  audioBase64: z.string().max(2_200_000).optional(),
  durationSeconds: z.number().min(0).max(V3_MAX_VOICE_DURATION_SECONDS),
  /** Typed fallback or dev-adapter text when Whisper external credentials are absent. */
  typedFallbackText: z.string().trim().max(300).optional(),
});
export type V3VoiceTranscribeInput = z.infer<typeof V3VoiceTranscribeInputSchema>;

export const V3VoiceCandidateMatchSchema = z.object({
  medicineId: MongoIdSchema,
  name: z.string(),
  genericName: z.string().nullable(),
  packSize: z.string().nullable(),
  rxRequired: z.boolean(),
  sellingPrice: z.number().nullable(),
  requiresConfirmation: z.boolean(),
});
export type V3VoiceCandidateMatch = z.infer<typeof V3VoiceCandidateMatchSchema>;

export const V3VoiceTranscribeResponseSchema = z.object({
  locale: V3LaunchLanguageSchema,
  transcript: z.string(),
  providerStatus: z.enum(["whisper", "dev_fallback", "unavailable"]),
  ambiguous: z.boolean(),
  requiresConfirmation: z.boolean(),
  candidates: z.array(V3VoiceCandidateMatchSchema),
  notice: z.string(),
});
export type V3VoiceTranscribeResponse = z.infer<typeof V3VoiceTranscribeResponseSchema>;

export const V3VoiceTtsInputSchema = z.object({
  locale: V3LaunchLanguageSchema.default("en"),
  text: z.string().trim().min(1).max(1000),
});
export type V3VoiceTtsInput = z.infer<typeof V3VoiceTtsInputSchema>;

export const V3VoiceTtsResponseSchema = z.object({
  locale: V3LaunchLanguageSchema,
  ttsAvailable: z.boolean(),
  providerStatus: z.enum(["indic_tts", "browser_speech_fallback", "unavailable"]),
  audioBase64: z.string().nullable(),
  mimeType: z.string().nullable(),
  fallbackText: z.string(),
  notice: z.string(),
});
export type V3VoiceTtsResponse = z.infer<typeof V3VoiceTtsResponseSchema>;

export const V3AccessibilityPrefsSchema = z.object({
  elderlyMode: z.boolean().default(false),
  largeText: z.boolean().default(false),
  highContrast: z.boolean().default(false),
  preferredLanguage: V3LaunchLanguageSchema.default("en"),
});
export type V3AccessibilityPrefs = z.infer<typeof V3AccessibilityPrefsSchema>;
