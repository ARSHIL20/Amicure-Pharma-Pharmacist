import { useState, type ReactElement } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, FileHeart, KeyRound, ShieldCheck, Unlink } from "lucide-react";
import { v3Api } from "@/api/v3";

export function V3HealthRecordsPage(): ReactElement {
  const queryClient = useQueryClient();

  // Record creation
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState<"PATIENT_REPORTED_MEDICATION" | "UPLOADED_RECORD">(
    "PATIENT_REPORTED_MEDICATION",
  );

  // Consent grant
  const [consentTarget, setConsentTarget] = useState("");
  const [consentPurpose, setConsentPurpose] = useState<
    "PHARMACIST_CONSULTATION_SHARE" | "DOCTOR_TELEHEALTH_SHARE" | "ABHA_RECORDS_EXCHANGE"
  >("PHARMACIST_CONSULTATION_SHARE");

  // Optional ABHA state
  const [abhaAddress, setAbhaAddress] = useState("");
  const [identityConsent, setIdentityConsent] = useState(false);
  const [abhaOtp, setAbhaOtp] = useState("");
  const [authorizeExchange, setAuthorizeExchange] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: records = [], isLoading: loadingRecords } = useQuery({
    queryKey: ["v3", "health-records"],
    queryFn: () => v3Api.listHealthRecords(),
  });

  const { data: consents = [] } = useQuery({
    queryKey: ["v3", "consents"],
    queryFn: () => v3Api.listConsents(),
  });

  const { data: abha } = useQuery({
    queryKey: ["v3", "abha"],
    queryFn: () => v3Api.getAbhaStatus(),
  });

  const createRecordMutation = useMutation({
    mutationFn: () =>
      v3Api.createHealthRecord({
        category,
        title,
        summary,
        encounterDate: new Date().toISOString(),
      }),
    onSuccess: () => {
      setTitle("");
      setSummary("");
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ["v3", "health-records"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const createConsentMutation = useMutation({
    mutationFn: () =>
      v3Api.createConsent({
        purpose: consentPurpose,
        grantedToLabel: consentTarget,
        expiresInDays: 30,
      }),
    onSuccess: () => {
      setConsentTarget("");
      void queryClient.invalidateQueries({ queryKey: ["v3", "consents"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const revokeConsentMutation = useMutation({
    mutationFn: (id: string) => v3Api.revokeConsent(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["v3", "consents"] }),
  });

  const initiateAbhaMutation = useMutation({
    mutationFn: () =>
      v3Api.initiateAbhaLink({
        abhaAddressOrNumber: abhaAddress,
        identityConsentAccepted: identityConsent as true,
      }),
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ["v3", "abha"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const verifyAbhaMutation = useMutation({
    mutationFn: () =>
      v3Api.verifyAbhaOtp({
        otp: abhaOtp,
        authorizeRecordsExchange: authorizeExchange,
      }),
    onSuccess: () => {
      setAbhaOtp("");
      void queryClient.invalidateQueries({ queryKey: ["v3", "abha"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const unlinkAbhaMutation = useMutation({
    mutationFn: () => v3Api.unlinkAbha(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["v3", "abha"] }),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 animate-fade-in">
      <header className="space-y-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <FileHeart className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Personal Health Timeline & Scoped Consents</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Personal Health Dashboard
        </h1>
        <p className="text-xs text-muted-foreground">
          Strictly distinguishes clinician-authored evidence, pharmacist-verified prescriptions,
          patient-supplied entries, and order purchase history (purchases never infer adherence or
          diagnosis).
        </p>
      </header>

      {errorMsg && (
        <div role="alert" className="rounded-card border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          {errorMsg}
        </div>
      )}

      {/* Optional ABHA Panel */}
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-heading text-base font-bold text-foreground">
            <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Optional ABHA Linking</span>
          </h2>
          <span className="badge bg-muted text-foreground border border-border">
            {abha?.state ?? "UNLINKED"} ({abha?.providerStatus ?? "dev_adapter"})
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {abha?.notice ??
            "ABHA linking is optional. Ordinary purchases and local health history always stay usable without ABHA."}
        </p>
        {abha?.maskedIdentifier && (
          <p className="text-xs font-mono text-foreground">
            Masked ID: {abha.maskedIdentifier} · Records Exchange:{" "}
            {abha.recordsExchangeAuthorized ? "Authorized" : "Not authorized (Identity only)"}
          </p>
        )}

        {abha?.state !== "LINKED" && abha?.state !== "PENDING" && (
          <div className="space-y-3 pt-1">
            <input
              type="text"
              placeholder="Optional ABHA address or 14-digit number…"
              value={abhaAddress}
              onChange={(e) => setAbhaAddress(e.target.value)}
              className="input-base text-xs"
            />
            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={identityConsent}
                onChange={(e) => setIdentityConsent(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>I consent to link my ABHA identity (distinct from record exchange consent).</span>
            </label>
            <button
              type="button"
              disabled={!abhaAddress.trim() || !identityConsent || initiateAbhaMutation.isPending}
              onClick={() => initiateAbhaMutation.mutate()}
              className="btn-secondary text-xs"
            >
              Start Optional ABHA Link
            </button>
          </div>
        )}

        {abha?.state === "PENDING" && (
          <div className="space-y-3 pt-1">
            <input
              type="text"
              maxLength={6}
              placeholder="Enter 6-digit ABHA verification OTP (never stored)…"
              value={abhaOtp}
              onChange={(e) => setAbhaOtp(e.target.value)}
              className="input-base font-mono text-xs"
            />
            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={authorizeExchange}
                onChange={(e) => setAuthorizeExchange(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Also authorize external ABDM health-record exchange</span>
            </label>
            <button
              type="button"
              disabled={abhaOtp.length !== 6 || verifyAbhaMutation.isPending}
              onClick={() => verifyAbhaMutation.mutate()}
              className="btn-primary text-xs"
            >
              Verify ABHA Link
            </button>
          </div>
        )}

        {abha?.state === "LINKED" && (
          <button
            type="button"
            onClick={() => unlinkAbhaMutation.mutate()}
            className="btn-ghost border border-border text-xs text-danger"
          >
            <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Unlink / Revoke ABHA</span>
          </button>
        )}
      </section>

      {/* Patient-Supplied Record Entry */}
      <section className="card space-y-3 p-5">
        <h2 className="font-heading text-base font-semibold text-foreground">
          Add Patient-Supplied Record or Reported Medication
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <select
            aria-label="Record category"
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as "PATIENT_REPORTED_MEDICATION" | "UPLOADED_RECORD")
            }
            className="input-base text-xs"
          >
            <option value="PATIENT_REPORTED_MEDICATION">Patient-Reported Medication</option>
            <option value="UPLOADED_RECORD">User-Supplied Health Note / Document</option>
          </select>
          <input
            type="text"
            placeholder="Title (e.g. Vitamin D3 weekly supplement)…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input-base text-xs"
          />
        </div>
        <textarea
          placeholder="Notes or details (tagged USER_SUPPLIED)…"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          className="input-base min-h-[72px] text-xs"
        />
        <button
          type="button"
          disabled={!title.trim() || !summary.trim() || createRecordMutation.isPending}
          onClick={() => createRecordMutation.mutate()}
          className="btn-primary text-xs"
        >
          Save Patient-Supplied Entry
        </button>
      </section>

      {/* Scoped Sharing Consents */}
      <section className="card space-y-3 p-5">
        <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Scoped Sharing Consent Grants</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Consent purpose"
            value={consentPurpose}
            onChange={(e) => setConsentPurpose(e.target.value as typeof consentPurpose)}
            className="input-base w-60 py-2 text-xs"
          >
            <option value="PHARMACIST_CONSULTATION_SHARE">Pharmacist Consultation Share</option>
            <option value="DOCTOR_TELEHEALTH_SHARE">Doctor Telehealth Share</option>
            <option value="ABHA_RECORDS_EXCHANGE">ABHA Records Exchange</option>
          </select>
          <input
            type="text"
            placeholder="Recipient label (e.g. Dr. Ananya Sharma)…"
            value={consentTarget}
            onChange={(e) => setConsentTarget(e.target.value)}
            className="input-base flex-1 py-2 text-xs"
          />
          <button
            type="button"
            disabled={!consentTarget.trim() || createConsentMutation.isPending}
            onClick={() => createConsentMutation.mutate()}
            className="btn-secondary py-2 text-xs"
          >
            Grant Scoped Consent
          </button>
        </div>
        {consents.map((grant) => (
          <div
            key={grant.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-button border border-border p-3 text-xs"
          >
            <div>
              <p className="font-semibold text-foreground">
                {grant.purpose} → {grant.grantedToLabel}
              </p>
              <p className="text-muted-foreground">
                State: {grant.state} · Expires {new Date(grant.expiresAt).toLocaleDateString("en-IN")}
              </p>
            </div>
            {grant.state === "ACTIVE" && (
              <button
                type="button"
                onClick={() => revokeConsentMutation.mutate(grant.id)}
                className="btn-ghost text-xs text-danger"
              >
                Revoke
              </button>
            )}
          </div>
        ))}
      </section>

      {/* Health Timeline */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-foreground">
          <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Chronological Health Timeline</span>
        </h2>
        {loadingRecords && <div className="skeleton h-28 w-full" />}
        {!loadingRecords && records.length === 0 && (
          <div className="card p-6 text-center text-xs text-muted-foreground">
            No timeline events recorded yet.
          </div>
        )}
        {records.map((item) => (
          <article key={item.id} className="card space-y-1.5 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-heading text-sm font-bold text-foreground">{item.title}</span>
              <span className="badge bg-muted text-foreground border border-border">
                {item.provenance} · Rev v{item.revision}
              </span>
            </div>
            <p className="text-foreground">{item.summary}</p>
            <p className="text-[11px] text-muted-foreground">
              Source: {item.source} · Author: {item.author} · Date:{" "}
              {new Date(item.encounterDate).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}
