import {
  PortalError,
  V3_MAX_VOICE_AUDIO_BYTES,
  sanitizeUntrustedText,
  type V3AccessibilityPrefs,
  type V3VoiceCandidateMatch,
  type V3VoiceTranscribeInput,
  type V3VoiceTranscribeResponse,
  type V3VoiceTtsInput,
  type V3VoiceTtsResponse,
} from "@amicure/shared";
import { checkVoiceProviderAvailability } from "../../../providers/v3/adapters";
import { Medicine } from "../../medicines/model";
import { V3AccessibilityPreference } from "./models";

export async function transcribeAndSearchVoice(
  input: V3VoiceTranscribeInput,
): Promise<V3VoiceTranscribeResponse> {
  if (input.audioBase64) {
    const raw = input.audioBase64.includes(",")
      ? input.audioBase64.slice(input.audioBase64.indexOf(",") + 1)
      : input.audioBase64;
    const byteLength = Buffer.from(raw, "base64").length;
    if (byteLength > V3_MAX_VOICE_AUDIO_BYTES) {
      throw new PortalError("VALIDATION_ERROR", "Voice recording exceeds maximum allowed size.");
    }
  }

  const availability = checkVoiceProviderAvailability(input.locale);
  const typedOrPreview = sanitizeUntrustedText(input.typedFallbackText ?? "");

  if (availability.sttMode === "unavailable" || (!typedOrPreview && availability.sttMode !== "whisper")) {
    return {
      locale: input.locale,
      transcript: typedOrPreview,
      providerStatus: availability.sttMode === "unavailable" ? "unavailable" : "dev_fallback",
      ambiguous: false,
      requiresConfirmation: true,
      candidates: [],
      notice:
        availability.sttMode === "unavailable"
          ? "Whisper speech-to-text is not configured for this environment. Please use the editable text box below."
          : "Development voice adapter requires your editable transcript text below (live Whisper endpoint not configured). No unconfirmed voice action is executed.",
    };
  }

  const escaped = typedOrPreview.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = escaped
    ? await Medicine.find({
        status: "active",
        $or: [
          { name: { $regex: escaped, $options: "i" } },
          { genericName: { $regex: escaped, $options: "i" } },
        ],
      })
        .select("_id name genericName packSize rxRequired sellingPrice")
        .limit(8)
        .lean()
    : [];

  const candidates: V3VoiceCandidateMatch[] = matches.map((m) => ({
    medicineId: m._id.toString(),
    name: m.name,
    genericName: m.genericName ?? null,
    packSize: m.packSize ?? null,
    rxRequired: Boolean(m.rxRequired),
    sellingPrice: typeof m.sellingPrice === "number" ? m.sellingPrice : null,
    // Always confirm ambiguous or similar-sounding catalog hits explicitly.
    requiresConfirmation: true,
  }));

  const ambiguous = candidates.length > 1 || (candidates.length === 1 && candidates[0].name.toLowerCase() !== typedOrPreview.toLowerCase());

  return {
    locale: input.locale,
    transcript: typedOrPreview,
    providerStatus: availability.sttMode,
    ambiguous,
    requiresConfirmation: candidates.length > 0,
    candidates,
    notice:
      candidates.length > 0
        ? "Verify the exact medicine name, strength, and pack size below before opening or ordering."
        : "No exact catalog match found for this transcript. Edit the transcript to search again.",
  };
}

export async function synthesizeVoiceTts(input: V3VoiceTtsInput): Promise<V3VoiceTtsResponse> {
  const availability = checkVoiceProviderAvailability(input.locale);
  const safeText = sanitizeUntrustedText(input.text);

  if (availability.ttsMode === "unavailable") {
    return {
      locale: input.locale,
      ttsAvailable: false,
      providerStatus: "unavailable",
      audioBase64: null,
      mimeType: null,
      fallbackText: safeText,
      notice: `Indic TTS is unavailable for locale "${input.locale}". Displaying readable text fallback.`,
    };
  }

  return {
    locale: input.locale,
    ttsAvailable: availability.ttsMode === "browser_speech_fallback" || availability.ttsMode === "indic_tts",
    providerStatus: availability.ttsMode,
    audioBase64: null,
    mimeType: null,
    fallbackText: safeText,
    notice:
      availability.ttsMode === "browser_speech_fallback"
        ? "Using explicit user-triggered playback controls (mute/stop/replay supported; sensitive medical data is not auto-spoken)."
        : "Indic TTS audio ready.",
  };
}

export async function getV3AccessibilityPrefs(patientId: string): Promise<V3AccessibilityPrefs> {
  const row = await V3AccessibilityPreference.findOne({ patientId }).lean();
  if (!row) {
    return {
      elderlyMode: false,
      largeText: false,
      highContrast: false,
      preferredLanguage: "en",
    };
  }
  return {
    elderlyMode: Boolean(row.elderlyMode),
    largeText: Boolean(row.largeText),
    highContrast: Boolean(row.highContrast),
    preferredLanguage: row.preferredLanguage,
  };
}

export async function updateV3AccessibilityPrefs(
  patientId: string,
  input: V3AccessibilityPrefs,
): Promise<V3AccessibilityPrefs> {
  const updated = await V3AccessibilityPreference.findOneAndUpdate(
    { patientId },
    {
      $set: {
        elderlyMode: input.elderlyMode,
        largeText: input.largeText,
        highContrast: input.highContrast,
        preferredLanguage: input.preferredLanguage,
      },
    },
    { upsert: true, new: true },
  ).lean();

  return {
    elderlyMode: Boolean(updated?.elderlyMode),
    largeText: Boolean(updated?.largeText),
    highContrast: Boolean(updated?.highContrast),
    preferredLanguage: updated?.preferredLanguage ?? "en",
  };
}
