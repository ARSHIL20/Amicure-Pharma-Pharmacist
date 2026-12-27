import { useState, type FormEvent, type ReactElement } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Briefcase, Lock, Wallet } from "lucide-react";
import { v4Api } from "@/api/v4";

export function V4BenefitsPage(): ReactElement {
  const [billRupees, setBillRupees] = useState("650");

  const { data: plan, isLoading, error } = useQuery({
    queryKey: ["v4", "benefits"],
    queryFn: () => v4Api.getBenefits(),
    retry: 0,
  });

  const previewMutation = useMutation({
    mutationFn: () => v4Api.previewBenefitCoPay(Math.max(100, Math.round(Number(billRupees) * 100))),
  });

  const handlePreview = (e: FormEvent) => {
    e.preventDefault();
    previewMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <header className="space-y-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Employer Healthcare Benefit Pilot</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Employer Allowance &amp; Patient Pay Fallback
        </h1>
        <p className="text-xs text-foreground/80">
          When your employer OPD cap is exhausted or expired, checkout automatically calculates standard patient self-pay without blocking care.
        </p>
      </header>

      {error ? (
        <div className="card p-5 text-sm text-foreground/80">{(error as Error).message}</div>
      ) : isLoading ? (
        <div className="card p-5 text-sm text-foreground/80">Loading employer plan...</div>
      ) : !plan ? (
        <div className="card p-5 text-sm text-foreground/80">
          No active employer benefit plan linked to this account. Standard patient self-pay applies.
        </div>
      ) : (
        <>
          <section className="card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-foreground/80">{plan.employerLabel}</p>
                <h2 className="font-heading text-lg font-bold text-foreground">{plan.planName}</h2>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  plan.exhausted
                    ? "border-warning bg-surface text-foreground"
                    : "border-primary bg-surface text-primary"
                }`}
              >
                {plan.exhausted ? "Cap Exhausted — Self-Pay Fallback Active" : "Active Allowance"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-foreground/80">Annual Cap</p>
                <p className="text-lg font-bold tabular-nums">₹{(plan.annualCapPaise / 100).toFixed(0)}</p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-foreground/80">Used</p>
                <p className="text-lg font-bold tabular-nums">₹{(plan.usedPaise / 100).toFixed(0)}</p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-foreground/80">Remaining Available</p>
                <p className="text-lg font-bold tabular-nums text-primary">
                  ₹{(plan.remainingCapPaise / 100).toFixed(0)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3 text-xs text-foreground/80 flex items-start gap-2">
              <Lock className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <span>{plan.privacyNotice}</span>
            </div>
          </section>

          <form onSubmit={handlePreview} className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="font-heading text-base font-bold text-foreground">Calculate Benefit Co-Pay</h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <input
                type="number"
                min={1}
                aria-label="Estimated bill amount in rupees"
                value={billRupees}
                onChange={(e) => setBillRupees(e.target.value)}
                className="input-base flex-1 min-w-[160px]"
              />
              <button type="submit" disabled={previewMutation.isPending} className="btn-primary min-h-[44px]">
                Preview Split
              </button>
            </div>
            {previewMutation.data && (
              <div className="rounded-xl border border-border bg-surface p-3 text-sm space-y-1">
                <p>
                  Employer Covered: <strong className="text-primary">₹{(previewMutation.data.employerCoveredPaise / 100).toFixed(2)}</strong>
                </p>
                <p>
                  Patient Payable Balance: <strong>₹{(previewMutation.data.patientPayablePaise / 100).toFixed(2)}</strong>
                </p>
              </div>
            )}
          </form>
        </>
      )}
    </div>
  );
}
