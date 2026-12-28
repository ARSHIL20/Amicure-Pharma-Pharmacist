import { z } from "zod";

/**
 * Amicure Pharma V4 — Consumer Portal Feature Flags & Foundation Status
 *
 * Notice: `docs/v4/CONTRACT.md`, `shared/src/v4`, and `server/src/modules/v4` do not
 * exist in the baseline checkout (`docs/v4/RIDER.md` & `v4-tasks.service.ts` exist for Rider).
 * All V4 pilots default OFF (`false`). In `NODE_ENV=production`, unconfigured external partners
 * stay disabled and never silently fall back to local simulation.
 */

export const V4_CONTRACT_VERSION = "v4-consumer-local-0.1" as const;

export const V4ConsumerFlagSchema = z.enum([
  "FLAG_V4_SOS",
  "FLAG_V4_VISITS",
  "FLAG_V4_LABS",
  "FLAG_V4_DONATIONS",
  "FLAG_V4_INSURANCE",
  "FLAG_V4_BENEFITS",
  "FLAG_V4_AYUSH",
  "FLAG_V4_REFILL_DRAFTS",
]);
export type V4ConsumerFlag = z.infer<typeof V4ConsumerFlagSchema>;
export const V4_CONSUMER_FLAGS = V4ConsumerFlagSchema.options;

export const DEFAULT_V4_CONSUMER_FLAGS: Readonly<Record<V4ConsumerFlag, boolean>> = Object.freeze({
  FLAG_V4_SOS: false,
  FLAG_V4_VISITS: false,
  FLAG_V4_LABS: false,
  FLAG_V4_DONATIONS: false,
  FLAG_V4_INSURANCE: false,
  FLAG_V4_BENEFITS: false,
  FLAG_V4_AYUSH: false,
  FLAG_V4_REFILL_DRAFTS: false,
});

export const V4ModeSchema = z.enum(["disabled", "local_simulation", "sandbox", "production"]);
export type V4Mode = z.infer<typeof V4ModeSchema>;

export const V4FlagDescriptorSchema = z.object({
  flag: V4ConsumerFlagSchema,
  enabled: z.boolean(),
  mode: V4ModeSchema,
  dependency: z.string(),
});
export type V4FlagDescriptor = z.infer<typeof V4FlagDescriptorSchema>;

export const V4_MISSING_FOUNDATION_DEPENDENCIES: Record<V4ConsumerFlag, string> = {
  FLAG_V4_SOS: "Verified 108/private EMS partner adapter, doctor on-call gateway, SMS family gateway",
  FLAG_V4_VISITS: "Admin doctor verification, core-zone clinician dispatch & payment/refund webhook",
  FLAG_V4_LABS: "Accredited NABL home-collection lab partner API & encrypted report bucket",
  FLAG_V4_DONATIONS: "Licensed partner pharmacy/NGO screening & cold-chain custody onboarding",
  FLAG_V4_INSURANCE: "NHA AB-PMJAY partner credentials, claims gateway & HPR/HFR tenant approval",
  FLAG_V4_BENEFITS: "Employer TPA partner contract & employee eligibility privacy firewall",
  FLAG_V4_AYUSH: "Reviewed AYUSH SKU catalog approval & statutory labeling registry",
  FLAG_V4_REFILL_DRAFTS: "Alexa / Google linked account intent webhook & NLU disambiguation service",
};

/**
 * Clinical prompt localization review status. Untranslated non-English prompts remain disabled
 * until clinically reviewed; English is reviewed baseline, while reviewed emergency/UI labels
 * are explicitly allowlisted per locale.
 */
export const V4_REVIEWED_EMERGENCY_COPY: Record<
  "en" | "hi" | "bn" | "ta" | "te",
  {
    reviewed: boolean;
    call112Label: string;
    emergencyNumber: string;
    noConfirmedResponder: string;
  }
> = {
  en: {
    reviewed: true,
    call112Label: "Call 112 (Emergency Services)",
    emergencyNumber: "112",
    noConfirmedResponder: "No responder confirmed",
  },
  hi: {
    reviewed: true,
    call112Label: "112 पर कॉल करें (आपातकालीन सेवा)",
    emergencyNumber: "112",
    noConfirmedResponder: "कोई रिस्पॉन्डर कन्फर्म नहीं हुआ",
  },
  bn: {
    reviewed: true,
    call112Label: "112 নম্বরে কল করুন (জরুরি পরিষেবা)",
    emergencyNumber: "112",
    noConfirmedResponder: "কোনো রেসপন্ডার নিশ্চিত হয়নি",
  },
  ta: {
    reviewed: true,
    call112Label: "112 எண்ணை அழைக்கவும் (அவசர உதவி)",
    emergencyNumber: "112",
    noConfirmedResponder: "பதிலளிப்பவர் இன்னும் உறுதிப்படுத்தப்படவில்லை",
  },
  te: {
    reviewed: true,
    call112Label: "112 కి కాల్ చేయండి (అత్యవసర సహాయం)",
    emergencyNumber: "112",
    noConfirmedResponder: "ఎవరూ ఇంకా నిర్ధారించబడలేదు",
  },
};
