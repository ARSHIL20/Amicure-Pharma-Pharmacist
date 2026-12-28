import { useEffect, useRef, useState, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bot,
  ExternalLink,
  MessageSquare,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  V3_LANGUAGE_LABELS,
  V3_LAUNCH_LANGUAGES,
  type V3AssistantResponseDto,
  type V3LaunchLanguage,
  type V3VoiceTranscribeResponse,
} from "@amicure/shared";
import { v3Api } from "@/api/v3";
import { useAccessibilityStore } from "@/store/accessibility.store";

export function V3AssistantPage(): ReactElement {
  const queryClient = useQueryClient();
  const preferredLang = useAccessibilityStore((s) => s.preferredLanguage);

  const [locale, setLocale] = useState<V3LaunchLanguage>(preferredLang);
  const [question, setQuestion] = useState("");
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [turns, setTurns] = useState<V3AssistantResponseDto[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Handoff modal/panel
  const [showHandoff, setShowHandoff] = useState(false);
  const [handoffTarget, setHandoffTarget] = useState<"pharmacist" | "doctor">("pharmacist");
  const [handoffReason, setHandoffReason] = useState("");
  const [shareConsent, setShareConsent] = useState(false);

  // Push-to-talk voice & TTS state
  const [recording, setRecording] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [transcriptInput, setTranscriptInput] = useState("");
  const [voiceResult, setVoiceResult] = useState<V3VoiceTranscribeResponse | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const { data: handoffs = [] } = useQuery({
    queryKey: ["v3", "handoffs"],
    queryFn: () => v3Api.listHandoffs(),
  });

  const askMutation = useMutation({
    mutationFn: () => v3Api.queryAssistant({ sessionId, locale, message: question }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setSessionId(res.sessionId);
      setTurns((prev) => [...prev, res]);
      setQuestion("");
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const handoffMutation = useMutation({
    mutationFn: () =>
      v3Api.createHandoff({
        sessionId,
        target: handoffTarget,
        shareSummaryConsent: shareConsent as true,
        reason: handoffReason || "Need verified clinical guidance",
      }),
    onSuccess: () => {
      setShowHandoff(false);
      setShareConsent(false);
      setHandoffReason("");
      void queryClient.invalidateQueries({ queryKey: ["v3", "handoffs"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const voiceMutation = useMutation({
    mutationFn: (text: string) =>
      v3Api.transcribeVoice({
        locale,
        durationSeconds: 30 - secondsLeft,
        typedFallbackText: text,
      }),
    onSuccess: (res) => {
      setVoiceResult(res);
      setErrorMsg(null);
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const ttsMutation = useMutation({
    mutationFn: (text: string) => v3Api.synthesizeTts({ locale, text }),
    onSuccess: (res) => {
      setTtsNotice(res.notice);
      if (!muted && res.ttsAvailable && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(res.fallbackText);
        utter.lang = locale;
        window.speechSynthesis.speak(utter);
      }
    },
  });

  const startPushToTalk = async () => {
    setErrorMsg(null);
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        setErrorMsg(
          "Microphone permission denied or unavailable. Typed medicine search remains ready below.",
        );
        return;
      }
    }
    setRecording(true);
    setSecondsLeft(30);
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          stopPushToTalk();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const stopPushToTalk = () => {
    setRecording(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 animate-fade-in">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            <span>AI Medicine Assistant & Voice Search</span>
          </div>
          <h1 className="mt-2 font-heading text-2xl font-bold text-foreground">
            Healthcare Companion Assistant
          </h1>
          <p className="text-xs text-muted-foreground">
            Informational only — cannot diagnose, prescribe, change orders, or approve
            prescriptions. Medicines & strengths remain un-altered across languages.
          </p>
        </div>

        <select
          aria-label="Assistant language"
          value={locale}
          onChange={(e) => setLocale(e.target.value as V3LaunchLanguage)}
          className="input-base w-44 py-2 text-xs"
        >
          {V3_LAUNCH_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {V3_LANGUAGE_LABELS[lang]}
            </option>
          ))}
        </select>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-card border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Voice Search & Indic TTS Card */}
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-semibold text-foreground">
            Accessible Voice Search (Push-to-Talk + Editable Transcript)
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMuted((m) => !m);
                if ("speechSynthesis" in window) window.speechSynthesis.cancel();
              }}
              aria-label={muted ? "Unmute voice playback" : "Mute voice playback"}
              className="btn-ghost border border-border px-3 py-1.5 text-xs"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              <span>{muted ? "Muted" : "Audio Ready"}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!recording ? (
            <button
              type="button"
              onClick={() => void startPushToTalk()}
              className="btn-secondary touch-target"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>Push to Talk (max 30s)</span>
            </button>
          ) : (
            <button type="button" onClick={stopPushToTalk} className="btn-primary touch-target">
              <MicOff className="h-4 w-4" aria-hidden="true" />
              <span>Stop ({secondsLeft}s left)</span>
            </button>
          )}
          <div className="flex flex-1 min-w-[200px] gap-2">
            <input
              type="text"
              placeholder="Type or edit spoken medicine name (e.g. Paracetamol)…"
              aria-label="Editable voice search transcript"
              value={transcriptInput}
              onChange={(e) => setTranscriptInput(e.target.value)}
              className="input-base py-2"
            />
            <button
              type="button"
              disabled={!transcriptInput.trim() || voiceMutation.isPending}
              onClick={() => voiceMutation.mutate(transcriptInput)}
              className="btn-primary px-4 py-2 text-xs shrink-0 touch-target"
            >
              Search Catalog
            </button>
          </div>
        </div>

        {voiceResult && (
          <div className="space-y-2 rounded-button border border-border bg-muted/30 p-3 text-xs">
            <p className="text-muted-foreground">{voiceResult.notice}</p>
            {voiceResult.candidates.map((cand) => (
              <div
                key={cand.medicineId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-button border border-border bg-surface p-2.5"
              >
                <div>
                  <p className="font-semibold text-foreground">{cand.name}</p>
                  <p className="text-muted-foreground">
                    {cand.genericName ?? "—"} · {cand.packSize ?? "Standard pack"}{" "}
                    {cand.rxRequired ? "· Rx Required" : ""}
                  </p>
                </div>
                <Link
                  to={`/medicine/${cand.medicineId}`}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  Confirm & View
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Grounded Q&A Stream */}
      <section className="card space-y-4 p-5">
        <div className="space-y-3">
          {turns.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Ask about general medicine usage, DDI safety screening, or prescription rules. You can
              always switch directly to a{" "}
              <Link to="/pharmacist-chat" className="font-semibold text-primary underline">
                Verified Pharmacist
              </Link>{" "}
              or{" "}
              <Link to="/consultations" className="font-semibold text-primary underline">
                Book a Doctor
              </Link>
              .
            </p>
          )}

          {turns.map((turn, idx) => (
            <div key={`${turn.sessionId}-${idx}`} className="space-y-2 rounded-card border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="badge bg-primary/10 text-primary border border-primary/20">
                  {turn.aiLabel}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => ttsMutation.mutate(turn.answer)}
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Read Aloud</span>
                  </button>
                  {"speechSynthesis" in window && (
                    <button
                      type="button"
                      onClick={() => window.speechSynthesis.cancel()}
                      className="btn-ghost px-2 py-1 text-xs"
                      aria-label="Stop speech playback"
                    >
                      <Square className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {turn.emergencyGuidance?.triggered && (
                <div
                  role="alert"
                  className="rounded-button border border-danger bg-danger/10 p-3 text-sm text-danger space-y-1"
                >
                  <p className="flex items-center gap-2 font-bold">
                    <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    <span>{turn.emergencyGuidance.headline}</span>
                  </p>
                  <p>{turn.emergencyGuidance.instructions}</p>
                </div>
              )}

              <p className="text-sm text-foreground">{turn.answer}</p>
              <p className="text-[11px] text-muted-foreground">{turn.informationalNotice}</p>

              {turn.citations.length > 0 && (
                <div className="space-y-1 border-t border-border pt-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Clinically Reviewed Sources
                  </p>
                  {turn.citations.map((cit) => (
                    <a
                      key={cit.sourceId}
                      href={cit.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 text-xs text-primary hover:underline"
                    >
                      <span>
                        {cit.title} ({cit.version})
                      </span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              )}

              {turn.suggestHandoff && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowHandoff(true)}
                    className="btn-secondary text-xs"
                  >
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    <span>Speak to Pharmacist / Doctor (Human Handoff)</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {ttsNotice && <p className="text-xs text-muted-foreground">{ttsNotice}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) askMutation.mutate();
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a general medicine question…"
            aria-label="Ask medicine information assistant"
            className="input-base flex-1"
          />
          <button
            type="submit"
            disabled={!question.trim() || askMutation.isPending}
            className="btn-primary touch-target"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{askMutation.isPending ? "Checking sources…" : "Ask"}</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <button
            type="button"
            onClick={() => setShowHandoff(true)}
            className="btn-ghost border border-border text-xs"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Request Human Handoff</span>
          </button>
          <Link to="/search" className="btn-ghost border border-border text-xs">
            Typed Medicine Search
          </Link>
        </div>
      </section>

      {/* Consent-Gated Handoff Form */}
      {showHandoff && (
        <section className="card space-y-3 border-primary/40 p-5" role="region" aria-label="Human handoff">
          <h2 className="font-heading text-base font-bold text-foreground">
            Request Verified Human Handoff
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              aria-label="Handoff target professional"
              value={handoffTarget}
              onChange={(e) => setHandoffTarget(e.target.value as "pharmacist" | "doctor")}
              className="input-base text-xs"
            >
              <option value="pharmacist">Verified Pharmacist</option>
              <option value="doctor">Verified Doctor</option>
            </select>
            <input
              type="text"
              placeholder="Reason for handoff…"
              value={handoffReason}
              onChange={(e) => setHandoffReason(e.target.value)}
              className="input-base text-xs"
            />
          </div>
          <label className="flex items-start gap-2.5 text-xs text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={shareConsent}
              onChange={(e) => setShareConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded-sm border-input accent-primary"
            />
            <span>
              I give explicit consent to share a redacted conversation summary with the assigned
              professional.
            </span>
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!shareConsent || handoffMutation.isPending}
              onClick={() => handoffMutation.mutate()}
              className="btn-primary text-xs"
            >
              {handoffMutation.isPending ? "Creating ticket…" : "Submit Handoff Ticket"}
            </button>
            <button type="button" onClick={() => setShowHandoff(false)} className="btn-ghost text-xs">
              Cancel
            </button>
          </div>
        </section>
      )}

      {/* Existing Handoff Tickets */}
      {handoffs.length > 0 && (
        <section className="card space-y-2 p-5">
          <h2 className="font-heading text-sm font-bold text-foreground">Handoff Tickets</h2>
          {handoffs.map((ticket) => (
            <div
              key={ticket.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-button border border-border p-3 text-xs"
            >
              <div>
                <p className="font-semibold text-foreground">{ticket.reason}</p>
                <p className="text-muted-foreground">{ticket.availabilityMessage}</p>
              </div>
              <span className="badge-rx">
                {ticket.professionalsAvailable ? ticket.status : `${ticket.status} · UNAVAILABLE`}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
