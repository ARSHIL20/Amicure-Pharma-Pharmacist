import { useState, type FormEvent, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileCheck, ShieldCheck, XCircle } from "lucide-react";
import { makeV4IdempotencyKey, v4Api } from "@/api/v4";
import { v3Api } from "@/api/v3";

export function V4EligibilityPage(): ReactElement {
  const queryClient = useQueryClient();

  const [memberIdentifier, setMemberIdentifier] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: checks = [], error: checksError } = useQuery({
    queryKey: ["v4", "eligibility"],
    queryFn: () => v4Api.listEligibility(),
    retry: 0,
  });

  const checkMutation = useMutation({
    mutationFn: () =>
      v4Api.checkEligibility({
        memberIdentifier: memberIdentifier.trim(),
        partnerCode: "AB_PMJAY_PARTNER",
        eligibilityConsentAccepted: true,
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setNotice(`Partner outcome (${res.maskedMemberId}): ${res.outcome} — ${res.notice}`);
      setMemberIdentifier("");
      void queryClient.invalidateQueries({ queryKey: ["v4", "eligibility"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
    },
  });

  const handleCheck = (e: FormEvent) => {
    e.preventDefault();
    if (!consentAccepted) {
      setErrorMsg("Explicit insurance eligibility check consent is required (separate from ABHA linking).");
      return;
    }
    checkMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Insurance Eligibility Pilot (Explicit Consent)</span>
          </div>
          <h1 className="font-heading text-2xl font-bold text-foreground">
            Check Ayushman Bharat / Partner Eligibility
          </h1>
          <p className="text-xs text-foreground/80">
            Linking an ABHA health address never grants insurance coverage or triggers claims automatically. Member IDs are stored masked (`****-****-1234`) and excluded from browser storage.
          </p>
        </div>
        <Link to="/claims" className="btn-secondary min-h-[44px]">
          Open Insurance Claims
        </Link>
      </header>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-danger bg-surface p-3 text-sm font-medium text-danger flex items-center gap-2">
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-primary bg-surface p-3 text-sm text-foreground flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {checksError ? (
        <div className="card p-5 text-sm text-foreground/80">{(checksError as Error).message}</div>
      ) : (
        <form onSubmit={handleCheck} className="card p-5 space-y-4">
          <h2 className="font-heading text-base font-bold text-foreground">Run Partner Eligibility Check</h2>
          <div>
            <label htmlFor="elig-id" className="block text-xs font-medium text-foreground/80 mb-1">
              PM-JAY Family / Policy Member Identifier
            </label>
            <input
              id="elig-id"
              type="text"
              value={memberIdentifier}
              onChange={(e) => setMemberIdentifier(e.target.value)}
              placeholder="Enter PM-JAY ID (never cached in browser storage)"
              className="input-base w-full"
              required
            />
          </div>
          <label className="flex items-start gap-2 text-xs text-foreground cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="h-4 w-4 mt-0.5 accent-primary"
            />
            <span>
              I give explicit consent to verify insurance eligibility with the AB-PMJAY partner gateway. I understand ABHA linking alone does not grant coverage.
            </span>
          </label>
          <button type="submit" disabled={checkMutation.isPending} className="btn-primary w-full min-h-[48px]">
            {checkMutation.isPending ? "Checking Eligibility..." : "Verify Insurance Eligibility"}
          </button>
        </form>
      )}

      <section className="space-y-3">
        <h2 className="font-heading text-base font-bold text-foreground">Recent Eligibility Checks</h2>
        {checks.length === 0 ? (
          <div className="card p-4 text-sm text-foreground/80">No eligibility checks run yet.</div>
        ) : (
          checks.map((c) => (
            <article key={c.id} className="card p-4 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-foreground">
                  {c.maskedMemberId} — <span className="text-primary">{c.outcome}</span>
                </p>
                {c.outcome === "ELIGIBLE" && (
                  <Link to="/claims" className="btn-secondary min-h-[44px] text-xs">
                    File Claim
                  </Link>
                )}
              </div>
              <p className="text-xs text-foreground/80">{c.notice}</p>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

export function V4ClaimsPage(): ReactElement {
  const queryClient = useQueryClient();

  const [eligibilityCheckId, setEligibilityCheckId] = useState("");
  const [amountRupees, setAmountRupees] = useState("1200");
  const [evidenceId, setEvidenceId] = useState("");
  const [notes, setNotes] = useState("");
  const [draftKey, setDraftKey] = useState(() => makeV4IdempotencyKey("claim"));

  const [resubmitClaimId, setResubmitClaimId] = useState<string | null>(null);
  const [resubmitRevision, setResubmitRevision] = useState(1);
  const [extraEvidenceId, setExtraEvidenceId] = useState("");
  const [responseNote, setResponseNote] = useState("");

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: checks = [] } = useQuery({
    queryKey: ["v4", "eligibility"],
    queryFn: () => v4Api.listEligibility(),
    retry: 0,
  });

  const { data: healthRecords = [] } = useQuery({
    queryKey: ["v3", "health-records-for-claims"],
    queryFn: () => v3Api.listHealthRecords(),
    retry: 0,
  });

  const { data: claims = [] } = useQuery({
    queryKey: ["v4", "claims"],
    queryFn: () => v4Api.listClaims(),
    retry: 0,
  });

  const eligibleChecks = checks.filter((c) => c.outcome === "ELIGIBLE");

  const createMutation = useMutation({
    mutationFn: () =>
      v4Api.createClaim(
        {
          eligibilityCheckId: eligibilityCheckId || eligibleChecks[0]?.id || "",
          amountPaise: Math.max(100, Math.round(Number(amountRupees) * 100)),
          evidenceRecordIds: [evidenceId || healthRecords[0]?.id || ""].filter(Boolean),
          notes: notes.trim(),
        },
        draftKey,
      ),
    onSuccess: (res) => {
      setErrorMsg(null);
      setNotice(
        res.replayed ? "Recovered existing claim submission safely." : "Insurance claim submitted to partner portal.",
      );
      setNotes("");
      setDraftKey(makeV4IdempotencyKey("claim"));
      void queryClient.invalidateQueries({ queryKey: ["v4", "claims"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
    },
  });

  const resubmitMutation = useMutation({
    mutationFn: () => {
      if (!resubmitClaimId) throw new Error("Choose a NEEDS_INFO claim.");
      return v4Api.resubmitClaim(resubmitClaimId, {
        expectedRevision: resubmitRevision,
        additionalEvidenceRecordIds: [extraEvidenceId || healthRecords[0]?.id || ""].filter(Boolean),
        responseNote: responseNote.trim(),
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setNotice("Additional claim evidence submitted cleanly.");
      setResubmitClaimId(null);
      setResponseNote("");
      void queryClient.invalidateQueries({ queryKey: ["v4", "claims"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
    },
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
            <FileCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Insurance Claims Tracking</span>
          </div>
          <h1 className="font-heading text-2xl font-bold text-foreground">Submit &amp; Track Claims</h1>
          <p className="text-xs text-foreground/80">
            Requires an active `ELIGIBLE` verification and explicit supporting health-record evidence. Partner denial or shortfall messages never hide manual payment options.
          </p>
        </div>
        <Link to="/eligibility" className="btn-secondary min-h-[44px]">
          Check Eligibility First
        </Link>
      </header>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-danger bg-surface p-3 text-sm font-medium text-danger">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-primary bg-surface p-3 text-sm text-foreground">
          {notice}
        </div>
      )}

      <form onSubmit={handleCreate} className="card p-5 space-y-4">
        <h2 className="font-heading text-base font-bold text-foreground">New Reimbursement Claim</h2>
        {eligibleChecks.length === 0 || healthRecords.length === 0 ? (
          <p className="text-xs text-foreground/80">
            Complete at least one <strong>ELIGIBLE</strong> check on <Link to="/eligibility" className="text-primary underline">/eligibility</Link> and store supporting evidence in <Link to="/health-records" className="text-primary underline">/health-records</Link> to submit a claim.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="claim-elig" className="block text-xs font-medium text-foreground/80 mb-1">
                  Eligible Verification Record
                </label>
                <select
                  id="claim-elig"
                  value={eligibilityCheckId || eligibleChecks[0].id}
                  onChange={(e) => setEligibilityCheckId(e.target.value)}
                  className="input-base w-full"
                >
                  {eligibleChecks.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.maskedMemberId} ({c.partnerCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="claim-amt" className="block text-xs font-medium text-foreground/80 mb-1">
                  Claim Amount (INR)
                </label>
                <input
                  id="claim-amt"
                  type="number"
                  min={1}
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  className="input-base w-full"
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="claim-ev" className="block text-xs font-medium text-foreground/80 mb-1">
                Explicit Health Record Evidence
              </label>
              <select
                id="claim-ev"
                value={evidenceId || healthRecords[0].id}
                onChange={(e) => setEvidenceId(e.target.value)}
                className="input-base w-full"
              >
                {healthRecords.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="claim-notes" className="block text-xs font-medium text-foreground/80 mb-1">
                Claim Notes
              </label>
              <input
                id="claim-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Lab report + outpatient pharmacy invoice"
                className="input-base w-full"
                required
              />
            </div>
            <button type="submit" disabled={createMutation.isPending} className="btn-primary w-full min-h-[48px]">
              Submit Claim
            </button>
          </>
        )}
      </form>

      {resubmitClaimId && (
        <section className="card p-5 space-y-3 border-warning bg-surface">
          <h2 className="font-heading text-base font-bold text-foreground">Submit Requested Claim Evidence</h2>
          <input
            type="text"
            value={extraEvidenceId}
            onChange={(e) => setExtraEvidenceId(e.target.value)}
            placeholder="Supporting Health Record ID"
            className="input-base w-full"
          />
          <input
            type="text"
            value={responseNote}
            onChange={(e) => setResponseNote(e.target.value)}
            placeholder="Explanation of attached evidence"
            className="input-base w-full"
          />
          <div className="flex gap-2">
            <button type="button" onClick={() => resubmitMutation.mutate()} className="btn-primary min-h-[44px]">
              Resubmit Claim
            </button>
            <button type="button" onClick={() => setResubmitClaimId(null)} className="btn-ghost min-h-[44px]">
              Cancel
            </button>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-heading text-base font-bold text-foreground">Submitted Claims</h2>
        {claims.length === 0 ? (
          <div className="card p-4 text-sm text-foreground/80">No claims submitted yet.</div>
        ) : (
          claims.map((clm) => (
            <article key={clm.id} className="card p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-foreground">
                  ₹{(clm.amountPaise / 100).toFixed(0)} — <span className="text-primary">{clm.status}</span>
                </p>
                <span className="text-xs text-foreground/80">rev v{clm.revision}</span>
              </div>
              <p className="text-xs text-foreground/80">{clm.notes}</p>
              {clm.infoRequestPrompt && (
                <p className="text-xs text-warning font-semibold">{clm.infoRequestPrompt}</p>
              )}
              {clm.rejectionReason && <p className="text-xs text-danger">{clm.rejectionReason}</p>}
              {clm.status === "NEEDS_INFO" && (
                <button
                  type="button"
                  onClick={() => {
                    setResubmitClaimId(clm.id);
                    setResubmitRevision(clm.revision);
                    setExtraEvidenceId(healthRecords[0]?.id ?? "");
                  }}
                  className="btn-secondary min-h-[44px] text-xs"
                >
                  Attach Evidence &amp; Resubmit
                </button>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
