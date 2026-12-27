import { useState, type ReactElement } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { v3Api } from "@/api/v3";

export function V3PharmacistChatPage(): ReactElement {
  const queryClient = useQueryClient();
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [topic, setTopic] = useState<"general_medicine" | "prescription" | "order">("general_medicine");
  const [shareConsent, setShareConsent] = useState(false);
  const [messageBody, setMessageBody] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: threads = [], isLoading, refetch } = useQuery({
    queryKey: ["v3", "chat-threads"],
    queryFn: () => v3Api.listChatThreads(),
  });

  const activeThreadId = selectedThreadId ?? threads[0]?.id ?? null;

  const { data: threadDetail, refetch: refetchMessages } = useQuery({
    queryKey: ["v3", "chat-messages", activeThreadId],
    queryFn: () => v3Api.listChatMessages(activeThreadId!),
    enabled: Boolean(activeThreadId),
  });

  const createThreadMutation = useMutation({
    mutationFn: () => v3Api.createChatThread({ topic, shareContextConsent: shareConsent }),
    onSuccess: (thread) => {
      setSelectedThreadId(thread.id);
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ["v3", "chat-threads"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const sendMutation = useMutation({
    mutationFn: () => {
      if (!activeThreadId) throw new Error("Create or select a thread first.");
      return v3Api.sendChatMessage(activeThreadId, {
        body: messageBody,
        clientMessageId:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
    },
    onSuccess: () => {
      setMessageBody("");
      setErrorMsg(null);
      void refetchMessages();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 animate-fade-in">
      <header className="space-y-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>One-to-One Clinical Chat</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Verified Pharmacist Chat
        </h1>
        <p className="text-xs text-muted-foreground">
          Scoped strictly to you and your assigned verified pharmacist. Delivery riders never see
          clinical chat messages or prescriptions.
        </p>
      </header>

      {errorMsg && (
        <div role="alert" className="rounded-card border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          {errorMsg}
        </div>
      )}

      <section className="card space-y-3 p-5">
        <h2 className="font-heading text-base font-semibold text-foreground">
          Start Pharmacist Conversation
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Chat topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value as "general_medicine" | "prescription" | "order")}
            className="input-base w-56 py-2 text-xs"
          >
            <option value="general_medicine">General Medicine Information</option>
            <option value="prescription">Prescription Verification Question</option>
            <option value="order">Assigned Order Clarification</option>
          </select>
          <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={shareConsent}
              onChange={(e) => setShareConsent(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span>Consent to share context with pharmacist</span>
          </label>
          <button
            type="button"
            disabled={createThreadMutation.isPending}
            onClick={() => createThreadMutation.mutate()}
            className="btn-primary text-xs touch-target"
          >
            {createThreadMutation.isPending ? "Connecting…" : "Start Thread"}
          </button>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <aside className="card space-y-2 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Threads
            </h2>
            <button type="button" onClick={() => void refetch()} className="btn-ghost p-1 text-xs">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {isLoading && <div className="skeleton h-20 w-full" />}
          {!isLoading && threads.length === 0 && (
            <p className="text-xs text-muted-foreground">No pharmacist threads started yet.</p>
          )}
          {threads.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedThreadId(t.id)}
              className={`w-full rounded-button border p-3 text-left text-xs transition-colors ${
                t.id === activeThreadId
                  ? "border-primary bg-primary/10"
                  : "border-border hover:bg-muted/50"
              }`}
            >
              <p className="font-semibold text-foreground">{t.topic.replace("_", " ")}</p>
              <p className="text-[11px] text-muted-foreground">
                {t.pharmacistAvailable ? t.pharmacist?.name : "Pharmacist offline (UNAVAILABLE)"}
              </p>
            </button>
          ))}
        </aside>

        <section className="card flex flex-col justify-between p-4 md:col-span-2 space-y-4">
          {threadDetail ? (
            <>
              <div className="border-b border-border pb-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                    <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                    {threadDetail.thread.pharmacist
                      ? `${threadDetail.thread.pharmacist.name} · ${threadDetail.thread.pharmacist.pharmacyName}`
                      : "Unassigned / Pharmacist Unavailable"}
                  </span>
                  <span className={threadDetail.thread.pharmacistAvailable ? "badge-success" : "badge-rx"}>
                    {threadDetail.thread.status}
                  </span>
                </div>
                <p className="text-muted-foreground">{threadDetail.thread.availabilityNotice}</p>
              </div>

              <div className="min-h-[200px] max-h-80 space-y-2 overflow-y-auto pr-1">
                {threadDetail.messages.length === 0 && (
                  <p className="text-xs text-muted-foreground">No messages yet.</p>
                )}
                {threadDetail.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-button p-3 text-xs ${
                      m.senderRole === "customer"
                        ? "ml-auto max-w-[85%] bg-primary/10 text-foreground border border-primary/20"
                        : "mr-auto max-w-[85%] bg-muted text-foreground border border-border"
                    }`}
                  >
                    <p className="mb-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                      {m.senderRole}
                    </p>
                    <p>{m.body}</p>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (messageBody.trim()) sendMutation.mutate();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  placeholder="Write a clinical question…"
                  aria-label="Pharmacist chat message"
                  className="input-base py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={!messageBody.trim() || sendMutation.isPending}
                  className="btn-primary px-4 py-2 text-xs shrink-0"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{sendMutation.isPending ? "Sending…" : "Send"}</span>
                </button>
              </form>
            </>
          ) : (
            <p className="py-12 text-center text-xs text-muted-foreground">
              Start a thread or pick an existing conversation to message a verified pharmacist.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
