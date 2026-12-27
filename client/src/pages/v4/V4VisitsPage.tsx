import { useState, type FormEvent, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, RefreshCw, Stethoscope, XCircle } from "lucide-react";
import { makeV4IdempotencyKey, v4Api, type V4VisitSlotDto } from "@/api/v4";

export function V4VisitsPage(): ReactElement {
  const queryClient = useQueryClient();

  const [selectedSlot, setSelectedSlot] = useState<V4VisitSlotDto | null>(null);
  const [zonePinCode, setZonePinCode] = useState("211001");
  const [addressLine, setAddressLine] = useState("");
  const [chiefConcern, setChiefConcern] = useState("");
  const [draftKey, setDraftKey] = useState(() => makeV4IdempotencyKey("visit"));
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: slots = [], isLoading: loadingSlots, error: slotsError, refetch: refetchSlots } = useQuery({
    queryKey: ["v4", "visit-slots"],
    queryFn: () => v4Api.listVisitSlots(),
    retry: 0,
  });

  const { data: visits = [], refetch: refetchVisits } = useQuery({
    queryKey: ["v4", "visits"],
    queryFn: () => v4Api.listVisits(),
    retry: 0,
  });

  const bookMutation = useMutation({
    mutationFn: async () => {
      if (!selectedSlot) throw new Error("Choose an available doctor visit slot first.");
      return v4Api.bookVisit(
        {
          doctorId: selectedSlot.doctorId,
          slotId: selectedSlot.slotId,
          mode: selectedSlot.mode,
          zonePinCode: zonePinCode.trim(),
          addressLine: addressLine.trim(),
          chiefConcern: chiefConcern.trim(),
        },
        draftKey,
      );
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setNotice(
        res.replayed
          ? "Existing home visit booking recovered safely."
          : `Home visit confirmed with ${res.visit.doctorName}. Post-visit e-prescriptions go directly into pharmacist review.`,
      );
      setSelectedSlot(null);
      setChiefConcern("");
      setDraftKey(makeV4IdempotencyKey("visit"));
      void queryClient.invalidateQueries({ queryKey: ["v4", "visit-slots"] });
      void queryClient.invalidateQueries({ queryKey: ["v4", "visits"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
      void refetchSlots();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (v: { id: string; revision: number }) =>
      v4Api.cancelVisit(v.id, v.revision, "Cancelled by patient"),
    onSuccess: (visit) => {
      setErrorMsg(null);
      setNotice(`Visit cancelled cleanly. Refund recorded: ₹${(visit.refundPaise / 100).toFixed(0)}.`);
      void queryClient.invalidateQueries({ queryKey: ["v4", "visit-slots"] });
      void queryClient.invalidateQueries({ queryKey: ["v4", "visits"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
    },
  });

  const handleBook = (e: FormEvent) => {
    e.preventDefault();
    bookMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <header className="space-y-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
          <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Doctor Home Visits (Zone-Gated Pilot)</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">Book Verified Home Visits</h1>
        <p className="text-xs text-foreground/80">
          60-minute immediate target dispatch applies strictly inside Core Zone 211001; scheduled slots serve zones 211001–211002. All visit fees, ETA targets, and refund terms are shown clearly before confirmation.
        </p>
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

      {slotsError ? (
        <section className="card p-5 space-y-2 border-warning bg-surface">
          <p className="text-sm font-semibold text-foreground">{(slotsError as Error).message}</p>
          <p className="text-xs text-foreground/80">
            You can still use <Link to="/consultations" className="text-primary underline">V3 Video Consultations</Link> anytime.
          </p>
        </section>
      ) : (
        <form onSubmit={handleBook} className="card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold text-foreground">
              1. Available Doctor Visit Slots
            </h2>
            <button type="button" onClick={() => void refetchSlots()} className="btn-ghost text-xs min-h-[44px] inline-flex items-center gap-1">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh Slots</span>
            </button>
          </div>

          {loadingSlots ? (
            <p className="text-sm text-foreground/80">Loading slots...</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {slots.map((slot) => {
                const chosen = selectedSlot?.slotId === slot.slotId;
                return (
                  <button
                    key={slot.slotId}
                    type="button"
                    disabled={!slot.available}
                    onClick={() => setSelectedSlot(slot)}
                    className={`rounded-xl border p-4 text-left space-y-1 transition min-h-[44px] ${
                      !slot.available
                        ? "border-border bg-surface opacity-60 cursor-not-allowed"
                        : chosen
                          ? "border-primary bg-primary/10"
                          : "border-border bg-surface hover:border-primary/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase text-primary">{slot.mode}</span>
                      <span className="text-sm font-bold tabular-nums">₹{(slot.feePaise / 100).toFixed(0)}</span>
                    </div>
                    <p className="text-sm font-semibold text-foreground">{slot.doctorName}</p>
                    <p className="text-xs text-foreground/80">{slot.slotLabel}</p>
                    <p className="text-xs text-foreground/80 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        PIN {slot.zonePinCode} — {slot.available ? slot.etaTargetMinutes ? `Target ${slot.etaTargetMinutes} min` : "Scheduled window" : "Slot taken"}
                      </span>
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {selectedSlot && (
            <div className="rounded-xl border border-border bg-surface p-3 text-xs text-foreground/80">
              <strong className="text-foreground">Fee &amp; Cancellation Policy:</strong> ₹{(selectedSlot.feePaise / 100).toFixed(0)} flat visit fee. {selectedSlot.cancellationTerms}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="visit-pin" className="block text-xs font-medium text-foreground/80 mb-1">
                Home PIN Code
              </label>
              <input
                id="visit-pin"
                type="text"
                maxLength={6}
                value={zonePinCode}
                onChange={(e) => setZonePinCode(e.target.value)}
                className="input-base w-full"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="visit-addr" className="block text-xs font-medium text-foreground/80 mb-1">
                Home Address
              </label>
              <input
                id="visit-addr"
                type="text"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                placeholder="House no., street, Civil Lines"
                className="input-base w-full"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="visit-concern" className="block text-xs font-medium text-foreground/80 mb-1">
              Chief Health Concern
            </label>
            <input
              id="visit-concern"
              type="text"
              value={chiefConcern}
              onChange={(e) => setChiefConcern(e.target.value)}
              placeholder="e.g., Persistent fever and weakness since 2 days"
              className="input-base w-full"
              required
            />
          </div>

          <button
            type="submit"
            disabled={!selectedSlot || bookMutation.isPending}
            className="btn-primary w-full min-h-[48px]"
          >
            {bookMutation.isPending ? "Confirming Home Visit..." : "Confirm Doctor Home Visit"}
          </button>
        </form>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold text-foreground">Your Home Visits</h2>
          <button type="button" onClick={() => void refetchVisits()} className="btn-ghost text-xs min-h-[44px]">
            Refresh
          </button>
        </div>
        {visits.length === 0 ? (
          <div className="card p-4 text-sm text-foreground/80">No home visit bookings yet.</div>
        ) : (
          visits.map((v) => (
            <article key={v.id} className="card p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">
                  {v.doctorName} — <span className="text-primary">{v.status}</span>
                </p>
                <p className="text-xs text-foreground/80">
                  PIN {v.zonePinCode} | {v.addressLine} | Fee ₹{(v.feePaise / 100).toFixed(0)} (rev v{v.revision})
                </p>
                {v.linkedV3PrescriptionId && (
                  <p className="text-xs text-primary">
                    e-Prescription routed to pharmacist queue (<Link to="/prescriptions" className="underline">View in V3 Prescriptions</Link>)
                  </p>
                )}
              </div>
              {["REQUESTED", "CONFIRMED", "REASSIGNED"].includes(v.status) && (
                <button
                  type="button"
                  onClick={() => cancelMutation.mutate({ id: v.id, revision: v.revision })}
                  disabled={cancelMutation.isPending}
                  className="btn-secondary min-h-[44px] text-xs"
                >
                  Cancel &amp; Refund
                </button>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
