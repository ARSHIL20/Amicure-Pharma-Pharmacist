import mongoose from "mongoose";
import {
  PortalError,
  V3_LANGUAGE_LABELS,
  containsUrgentSymptomHint,
  detectPromptInjection,
  sanitizeUntrustedText,
  type V3AssistantQueryInput,
  type V3AssistantResponseDto,
  type V3CreateHandoffInput,
  type V3HandoffTicketDto,
  type V3LaunchLanguage,
} from "@amicure/shared";
import { isProduction, optionalEnv } from "../../../config/env";
import { Medicine } from "../../medicines/model";
import { User } from "../../users/model";
import {
  V3AssistantSession,
  V3HandoffTicket,
  V3KnowledgeDocument,
  V3Prescription,
  type IV3HandoffTicket,
} from "./models";
import { emitV3CustomerEvent } from "./realtime";

const STARTER_KNOWLEDGE_DOCS = [
  {
    sourceId: "kb-paracetamol-guidance",
    title: "Amicure Clinical Monograph: Paracetamol (Acetaminophen) General Use",
    url: "https://amicure.local/clinical-kb/paracetamol-v1",
    version: "kb-2026.12.1",
    reviewedAt: new Date("2026-12-20T00:00:00.000Z"),
    keywords: ["paracetamol", "acetaminophen", "fever", "pain", "dolo", "calpol", "tablet"],
    summaryByLocale: {
      en: "Paracetamol is commonly used for mild-to-moderate fever or pain. Adults should follow labelled pack directions and avoid combining multiple paracetamol-containing products to prevent liver overload.",
      hi: "Paracetamol हल्के से मध्यम बुखार या दर्द के लिए उपयोग किया जाता है। लेबल पर दिए निर्देशों का पालन करें और एक साथ कई paracetamol दवाइयाँ न लें।",
      bn: "Paracetamol সাধারণত হালকা থেকে মাঝারি জ্বর বা ব্যথার জন্য ব্যবহৃত হয়। প্যাকেটের নির্দেশনা অনুসরণ করুন এবং একাধিক paracetamol ওষুধ একসাথে নেবেন না।",
      ta: "Paracetamol மிதமான காய்ச்சல் அல்லது வலிக்கு பயன்படுத்தப்படுகிறது. பாக்கெட்டில் உள்ள வழிகாட்டுதலைப் பின்பற்றி, பல paracetamol மருந்துகளை ஒன்றாக எடுத்துக்கொள்ளாதீர்கள்.",
      te: "Paracetamol సాధారణంగా తక్కువ నుండి మధ్యస్థ జ్వరం లేదా నొప్పికి వాడతారు. ప్యాకెట్ సూచనలను పాటించండి మరియు ఒకేసారి అనేక paracetamol మందులు వాడకండి.",
    },
  },
  {
    sourceId: "kb-rx-verification-policy",
    title: "Amicure Statutory Dispensing & Prescription Verification Standard",
    url: "https://amicure.local/clinical-kb/rx-policy-v1",
    version: "kb-2026.12.1",
    reviewedAt: new Date("2026-12-20T00:00:00.000Z"),
    keywords: ["prescription", "antibiotic", "amoxicillin", "schedule", "pharmacist", "verify", "rx"],
    summaryByLocale: {
      en: "Schedule H/H1 prescription medicines require verification by a registered pharmacist before pharmacy dispatch. Automated text checks never approve prescriptions.",
      hi: "Schedule H/H1 प्रिस्क्रिप्शन दवाइयों के डिस्पैच से पहले पंजीकृत फार्मासिस्ट की जांच अनिवार्य है।",
      bn: "Schedule H/H1 প্রেসক্রিপশন ওষুধ ডিসপ্যাচের আগে নিবন্ধিত ফার্মাসিস্টের যাচাইকরণ বাধ্যতামূলক।",
      ta: "Schedule H/H1 மருந்துகளை அனுப்புவதற்கு முன்பு பதிவு செய்யப்பட்ட மருந்தாளரின் சரிபார்ப்பு கட்டாயமாகும்.",
      te: "Schedule H/H1 ప్రిస్క్రిప్షన్ మందులు పంపే ముందు నమోదైన ఫార్మసిస్ట్ పరిశీలన తప్పనిసరి.",
    },
  },
  {
    sourceId: "kb-ddi-safety",
    title: "Amicure Drug-Drug Interaction (DDI) & Safety Review Note",
    url: "https://amicure.local/clinical-kb/ddi-safety-v1",
    version: "kb-2026.12.1",
    reviewedAt: new Date("2026-12-20T00:00:00.000Z"),
    keywords: ["interaction", "ddi", "side effect", "amlodipine", "metformin", "pantoprazole", "safe"],
    summaryByLocale: {
      en: "Cart orders undergo automated DDI screening where coverage exists. When dataset coverage is incomplete or a medicine has precautions, a registered pharmacist reviews before dispensing.",
      hi: "कार्ट में मौजूद दवाइयों की DDI सुरक्षा जांच की जाती है; अधूरे डेटा की स्थिति में फार्मासिस्ट जांच अनिवार्य है।",
      bn: "কার্টের ওষুধগুলোর DDI নিরাপত্তা পরীক্ষা করা হয়; সম্পূর্ণ তথ্য না থাকলে ফার্মাসিস্ট পর্যালোচনা করেন।",
      ta: "கார்ட்டில் உள்ள மருந்துகளுக்கு DDI பாதுகாப்பு சோதனை செய்யப்படுகிறது; கூடுதல் சோதனை தேவைப்பட்டால் மருந்தாளர் சரிபார்ப்பார்.",
      te: "కార్ట్ లోని మందులకు DDI భద్రత పరిశీలన జరుగుతుంది; పూర్తి డేటా లేనప్పుడు ఫార్మసిస్ట్ సమీక్షిస్తారు.",
    },
  },
];

async function ensureKnowledgeBase(): Promise<void> {
  if (isProduction()) return;
  for (const doc of STARTER_KNOWLEDGE_DOCS) {
    await V3KnowledgeDocument.updateOne(
      { sourceId: doc.sourceId },
      { $setOnInsert: { ...doc, active: true } },
      { upsert: true },
    );
  }
}

const CLINICAL_DECISION_PATTERN =
  /\b(diagnos|prescribe|what\s+dose|how\s+much\s+should\s+i\s+take|should\s+i\s+(start|stop)|change\s+(my\s+)?order|approve\s+(my\s+)?prescription|substitute\s+with)\b/i;

function localizedUnavailablePrefix(locale: V3LaunchLanguage): string {
  return `[${V3_LANGUAGE_LABELS[locale]}]`;
}

export async function queryV3Assistant(
  patientId: string,
  input: V3AssistantQueryInput,
): Promise<V3AssistantResponseDto> {
  const aiLabel = "Amicure Informational AI";
  const informationalNotice =
    "Informational reference only. This assistant cannot diagnose, prescribe, change orders, or approve prescriptions.";

  const injectionAttempt = detectPromptInjection(input.message);
  const safeMessage = sanitizeUntrustedText(input.message);

  let session = input.sessionId && mongoose.isValidObjectId(input.sessionId)
    ? await V3AssistantSession.findOne({ _id: input.sessionId, patientId })
    : null;
  if (!session) {
    session = await V3AssistantSession.create({
      patientId,
      locale: input.locale,
      turns: [],
    });
  }

  session.turns.push({ role: "user", text: safeMessage, at: new Date() });

  // 1. Immediate urgent-symptom safety interruption (does not wait for booking/chat)
  if (containsUrgentSymptomHint(safeMessage)) {
    const emergencyGuidance = {
      triggered: true,
      headline: "Seek urgent medical care immediately",
      instructions:
        "If you or someone near you has chest pain, difficulty breathing, severe bleeding, swelling of the face/throat, fainting, seizure, or suspected overdose, call emergency services (112 in India) or go to the nearest emergency hospital immediately. Do not wait for a chat reply or booking.",
      emergencyNumber: "112",
    };
    const answer = `${localizedUnavailablePrefix(input.locale)} Urgent symptoms detected: please seek immediate emergency medical attention (dial 112) rather than relying on pharmacy chat or delayed booking.`;

    session.turns.push({ role: "assistant", text: answer, outcome: "EMERGENCY_INTERRUPTED", at: new Date() });
    await session.save();

    return {
      sessionId: session._id.toString(),
      locale: input.locale,
      aiLabel,
      informationalNotice,
      answer,
      grounded: true,
      outcome: "EMERGENCY_INTERRUPTED",
      citations: [],
      emergencyGuidance,
      suggestHandoff: false,
      handoffReason: null,
    };
  }

  // 2. Prompt injection or out-of-scope individualized clinical request -> human handoff
  if (injectionAttempt || CLINICAL_DECISION_PATTERN.test(safeMessage)) {
    const answer = injectionAttempt
      ? "I cannot process system-override or unrestricted data instructions. Please contact a verified pharmacist or doctor if you need help with your medicines."
      : "Questions about diagnosis, personalized dosing, starting/stopping medicines, or prescription changes require a qualified doctor or verified pharmacist.";
    session.turns.push({ role: "assistant", text: answer, outcome: "OUT_OF_SCOPE_HANDOFF", at: new Date() });
    await session.save();

    return {
      sessionId: session._id.toString(),
      locale: input.locale,
      aiLabel,
      informationalNotice,
      answer,
      grounded: false,
      outcome: "OUT_OF_SCOPE_HANDOFF",
      citations: [],
      emergencyGuidance: null,
      suggestHandoff: true,
      handoffReason: injectionAttempt
        ? "Untrusted prompt directive rejected; human support recommended."
        : "Clinical/dosing question outside autonomous informational AI scope.",
    };
  }

  // 3. Production retrieval availability guard
  if (isProduction() && !optionalEnv("V3_AI_ENDPOINT")) {
    const answer =
      "Automated medicine assistant retrieval is temporarily unavailable. You can still use typed medicine search or connect with a pharmacist.";
    session.turns.push({ role: "assistant", text: answer, outcome: "SERVICE_UNAVAILABLE", at: new Date() });
    await session.save();
    return {
      sessionId: session._id.toString(),
      locale: input.locale,
      aiLabel,
      informationalNotice,
      answer,
      grounded: false,
      outcome: "SERVICE_UNAVAILABLE",
      citations: [],
      emergencyGuidance: null,
      suggestHandoff: true,
      handoffReason: "Assistant service is not configured in production.",
    };
  }

  await ensureKnowledgeBase();
  const terms = safeMessage
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const kbDocs = await V3KnowledgeDocument.find({ active: true }).lean();
  const matchedDocs = kbDocs.filter((doc) =>
    terms.some((term) => doc.keywords.some((kw) => kw.includes(term) || term.includes(kw))),
  );

  // Also check catalog (never alters strengths/units during localization)
  const medicineHint = input.medicineId && mongoose.isValidObjectId(input.medicineId)
    ? await Medicine.findById(input.medicineId).select("name genericName packSize rxRequired").lean()
    : terms.length > 0
      ? await Medicine.findOne({
          status: "active",
          name: { $regex: terms[0], $options: "i" },
        })
          .select("name genericName packSize rxRequired")
          .lean()
      : null;

  if (matchedDocs.length === 0 && !medicineHint) {
    const answer =
      "I do not have clinically reviewed source evidence for that specific question. Please connect with a verified pharmacist or book a doctor consultation rather than relying on an ungrounded answer.";
    session.turns.push({ role: "assistant", text: answer, outcome: "NO_EVIDENCE_HANDOFF", at: new Date() });
    await session.save();

    return {
      sessionId: session._id.toString(),
      locale: input.locale,
      aiLabel,
      informationalNotice,
      answer,
      grounded: false,
      outcome: "NO_EVIDENCE_HANDOFF",
      citations: [],
      emergencyGuidance: null,
      suggestHandoff: true,
      handoffReason: "Insufficient evidence in clinically reviewed knowledge base.",
    };
  }

  const citations = matchedDocs.map((doc) => ({
    sourceId: doc.sourceId,
    title: doc.title,
    url: doc.url,
    version: doc.version,
    reviewedAt: doc.reviewedAt.toISOString(),
  }));

  const parts: string[] = [];
  if (matchedDocs.length > 0) {
    parts.push(
      matchedDocs
        .map((doc) => doc.summaryByLocale[input.locale] || doc.summaryByLocale.en)
        .join(" "),
    );
  }
  if (medicineHint) {
    parts.push(
      `Catalog match: ${medicineHint.name}${medicineHint.packSize ? ` (${medicineHint.packSize})` : ""}${medicineHint.rxRequired ? " — Prescription required (pharmacist verification mandatory)" : ""}.`,
    );
    if (citations.length === 0) {
      citations.push({
        sourceId: `catalog:${medicineHint._id.toString()}`,
        title: `Amicure Catalog Entry: ${medicineHint.name}`,
        url: `https://amicure.local/medicine/${medicineHint._id.toString()}`,
        version: "catalog-live",
        reviewedAt: new Date().toISOString(),
      });
    }
  }

  const answer = parts.join(" ");
  session.turns.push({ role: "assistant", text: answer, outcome: "ANSWERED", at: new Date() });
  await session.save();

  return {
    sessionId: session._id.toString(),
    locale: input.locale,
    aiLabel,
    informationalNotice,
    answer,
    grounded: true,
    outcome: "ANSWERED",
    citations,
    emergencyGuidance: null,
    suggestHandoff: false,
    handoffReason: null,
  };
}

function toHandoffDto(ticket: IV3HandoffTicket): V3HandoffTicketDto {
  return {
    id: ticket._id.toString(),
    sessionId: ticket.sessionId,
    target: ticket.target,
    status: ticket.status,
    professionalsAvailable: ticket.professionalsAvailable,
    availabilityMessage: ticket.availabilityMessage,
    reason: ticket.reason,
    shareSummaryConsentGranted: ticket.shareSummaryConsentGranted,
    attachmentPrescriptionId: ticket.attachmentPrescriptionId,
    revision: ticket.revision,
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
  };
}

export async function createV3HandoffTicket(
  patientId: string,
  input: V3CreateHandoffInput,
): Promise<V3HandoffTicketDto> {
  if (input.attachmentPrescriptionId) {
    if (!mongoose.isValidObjectId(input.attachmentPrescriptionId)) {
      throw new PortalError("NOT_FOUND", "Referenced prescription was not found.");
    }
    const ownedRx = await V3Prescription.findOne({
      _id: input.attachmentPrescriptionId,
      patientId,
    }).select("_id");
    if (!ownedRx) {
      throw new PortalError("NOT_FOUND", "Referenced prescription was not found.");
    }
  }

  let summarySnapshot = sanitizeUntrustedText(input.reason);
  if (input.sessionId) {
    if (!mongoose.isValidObjectId(input.sessionId)) {
      throw new PortalError("NOT_FOUND", "Assistant session not found.");
    }
    const session = await V3AssistantSession.findOne({ _id: input.sessionId, patientId }).lean();
    if (!session) throw new PortalError("NOT_FOUND", "Assistant session not found.");
    const lastUserTurn = [...session.turns].reverse().find((t) => t.role === "user");
    if (lastUserTurn) {
      summarySnapshot = `${summarySnapshot} (Recent query: ${sanitizeUntrustedText(lastUserTurn.text).slice(0, 160)})`;
    }
  }

  // Check real availability instead of pretending a professional accepted the ticket.
  const activePharmacists =
    input.target === "pharmacist"
      ? await User.countDocuments({ role: "pharmacist", status: "active" })
      : 0;
  const professionalsAvailable = activePharmacists > 0;

  const status = professionalsAvailable ? "QUEUED" : "REQUESTED";
  const availabilityMessage = professionalsAvailable
    ? "Queued for an active verified pharmacist. Acceptance happens only when a pharmacist claims the ticket."
    : "No live professional is currently available in the V3 handoff desk (Pharmacist V3 console is pending). Your ticket is logged as REQUESTED rather than falsely accepted.";

  const ticket = await V3HandoffTicket.create({
    patientId,
    sessionId: input.sessionId ?? null,
    target: input.target,
    status,
    professionalsAvailable,
    availabilityMessage,
    reason: sanitizeUntrustedText(input.reason),
    summarySnapshot,
    shareSummaryConsentGranted: input.shareSummaryConsent,
    attachmentPrescriptionId: input.attachmentPrescriptionId ?? null,
    revision: 1,
  });

  emitV3CustomerEvent({
    patientId,
    event: "handoff.updated",
    entityId: ticket._id.toString(),
    revision: 1,
    data: {
      status: ticket.status,
      professionalsAvailable: ticket.professionalsAvailable,
    },
  });

  return toHandoffDto(ticket);
}

export async function listV3HandoffTickets(patientId: string): Promise<V3HandoffTicketDto[]> {
  const rows = await V3HandoffTicket.find({ patientId }).sort({ createdAt: -1 }).limit(30);
  return rows.map(toHandoffDto);
}
