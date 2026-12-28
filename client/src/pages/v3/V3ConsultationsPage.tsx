import { useState, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Video,
  XCircle,
} from "lucide-react";
import type { V3ConsultationJoinDto, V3DoctorEPrescriptionDto } from "@amicure/shared";
import { v3Api } from "@/api/v3";

export function V3ConsultationsPage(): ReactElement {
  const queryClient = useQueryClient();
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");
  const [selectedSlot, setSelectedSlot] = useState<string>("");
  const [chiefConcern, setChiefConcern] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [deviceCheckOk, setDeviceCheckOk] = useState<boolean | null>(null);
  const [joinSession, setJoinSession] = useState<V3ConsultationJoinDto | null>(null);
  const [eRxDetail, setERxDetail] = useState<V3DoctorEPrescriptionDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: doctors = [], isLoading: loadingDoctors } = useQuery({
    queryKey: ["v3", "doctors"],
    queryFn: () => v3Api.listDoctors(),
  });

  const { data: consultations = [], isLoading: loadingConsults } = useQuery({
    queryKey: ["v3", "consultations"],
    queryFn: () => v3Api.listConsultations(),
  });

  const chosenDoctor = doctors.find((d) => d.id === selectedDoctorId) ?? doctors[0];
  const chosenSlot = selectedSlot || chosenDoctor?.availableSlots[0] || "";

  const bookMutation = useMutation({
    mutationFn: () => {
      if (!chosenDoctor || !chosenSlot) throw new Error("Choose a doctor and time slot.");
      return v3Api.bookConsultation({
        doctorId: chosenDoctor.id,
        slotStart: chosenSlot,
        locale: chosenDoctor.languages[0] ?? "en",
        chiefConcern,
        consentAccepted: consentAccepted as true,
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setChiefConcern("");
      setConsentAccepted(false);
      void queryClient.invalidateQueries({ queryKey: ["v3", "consultations"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => v3Api.cancelConsultation(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["v3", "consultations"] }),
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const joinMutation = useMutation({
    mutationFn: (id: string) => v3Api.joinConsultation(id),
    onSuccess: (res) => {
      setJoinSession(res);
      void queryClient.invalidateQueries({ queryKey: ["v3", "consultations"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const loadERxMutation = useMutation({
    mutationFn: (consultationId: string) => v3Api.getConsultationEPrescription(consultationId),
    onSuccess: (res) => setERxDetail(res),
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const runDeviceCheck = async () => {
    setErrorMsg(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setDeviceCheckOk(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      stream.getTracks().forEach((t) => t.stop());
      setDeviceCheckOk(true);
    } catch {
      setDeviceCheckOk(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 animate-fade-in">
      <header className="space-y-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Video className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Telehealth Video Consultations</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Doctor Consultations & E-Prescriptions
        </h1>
        <p className="text-xs text-muted-foreground">
          Consult verified doctors independently of ordering medicines. Recording defaults to OFF,
          and any issued e-prescription routes into mandatory pharmacist verification before purchase.
        </p>
      </header>

      {errorMsg && (
        <div role="alert" className="rounded-card border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          {errorMsg}
        </div>
      )}

      {/* Doctor Selection & Booking */}
      <section className="card space-y-4 p-5">
        <h2 className="font-heading text-lg font-semibold text-foreground">Verified Doctors</h2>
        {loadingDoctors && <div className="skeleton h-24 w-full" />}
        {!loadingDoctors && doctors.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No verified consultation doctors are available right now.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {doctors.map((doc) => {
            const active = chosenDoctor?.id === doc.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => {
                  setSelectedDoctorId(doc.id);
                  setSelectedSlot(doc.availableSlots[0] ?? "");
                }}
                className={`rounded-card border p-4 text-left transition-all ${
                  active ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-heading font-bold text-sm text-foreground">{doc.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {doc.specialty} · Reg {doc.registrationNumber}
                    </p>
                  </div>
                  <span className="badge-success">{doc.verificationStatus}</span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Languages: {doc.languages.join(", ")} · Fee:{" "}
                  <span className="font-semibold text-foreground tabular-nums">
                    ₹{(doc.feePaise / 100).toFixed(2)}
                  </span>
                </p>
              </button>
            );
          })}
        </div>

        {chosenDoctor && (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="consult-slot" className="mb-1 block text-xs font-semibold text-foreground">
                  Available Slot
                </label>
                <select
                  id="consult-slot"
                  value={chosenSlot}
                  onChange={(e) => setSelectedSlot(e.target.value)}
                  className="input-base text-xs"
                >
                  {chosenDoctor.availableSlots.map((slot) => (
                    <option key={slot} value={slot}>
                      {new Date(slot).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="consult-concern" className="mb-1 block text-xs font-semibold text-foreground">
                  Reason / Chief Concern
                </label>
                <input
                  id="consult-concern"
                  type="text"
                  value={chiefConcern}
                  onChange={(e) => setChiefConcern(e.target.value)}
                  placeholder="Describe symptoms or follow-up question…"
                  className="input-base text-xs"
                />
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                I consent to telehealth video consultation. Audio/video recording remains OFF by
                default.
              </span>
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!consentAccepted || !chiefConcern.trim() || bookMutation.isPending}
                onClick={() => bookMutation.mutate()}
                className="btn-primary text-xs touch-target"
              >
                <Calendar className="h-4 w-4" aria-hidden="true" />
                <span>{bookMutation.isPending ? "Booking…" : "Book Consultation"}</span>
              </button>
              <button
                type="button"
                onClick={() => void runDeviceCheck()}
                className="btn-secondary text-xs touch-target"
              >
                Pre-Join Camera/Mic Check
              </button>
              {deviceCheckOk !== null && (
                <span className={deviceCheckOk ? "badge-success" : "badge-rx"}>
                  {deviceCheckOk ? "Devices ready" : "Camera/mic denied — check permissions"}
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Active Session Token Panel */}
      {joinSession && (
        <section className="card space-y-2 border-primary/40 p-5 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-primary">
              Waiting / Session Room Ready
            </h2>
            <span className="badge-success">Recording: OFF</span>
          </div>
          <p className="text-foreground">{joinSession.notice}</p>
          <p className="font-mono text-muted-foreground">
            Provider: {joinSession.providerName} · Channel: {joinSession.channelName ?? "—"} ·
            Expires: {new Date(joinSession.expiresAt).toLocaleTimeString("en-IN")} IST
          </p>
        </section>
      )}

      {/* Consultation History & E-Prescription */}
      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold text-foreground">Your Appointments</h2>
        {loadingConsults && <div className="skeleton h-20 w-full" />}
        {!loadingConsults && consultations.length === 0 && (
          <div className="card p-6 text-center text-xs text-muted-foreground">
            No consultations booked yet.
          </div>
        )}
        {consultations.map((c) => (
          <article key={c.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span className="font-heading font-bold text-sm text-foreground">
                  {c.doctorName}
                </span>
                <span className="badge bg-muted text-foreground border border-border">
                  {c.status}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {new Date(c.slotStart).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST ·
                Reg {c.doctorRegistrationNumber}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {["CONFIRMED", "IN_PROGRESS"].includes(c.status) && (
                <button
                  type="button"
                  onClick={() => joinMutation.mutate(c.id)}
                  className="btn-primary px-3 py-2 text-xs"
                >
                  Join Session
                </button>
              )}
              {["REQUESTED", "CONFIRMED"].includes(c.status) && (
                <button
                  type="button"
                  onClick={() => cancelMutation.mutate(c.id)}
                  className="btn-ghost text-xs text-danger"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}
              {c.linkedEPrescriptionId && (
                <button
                  type="button"
                  onClick={() => loadERxMutation.mutate(c.id)}
                  className="btn-secondary px-3 py-2 text-xs"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>View E-Prescription</span>
                </button>
              )}
            </div>
          </article>
        ))}
      </section>

      {eRxDetail && (
        <section className="card space-y-3 border-primary/30 p-5 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-base font-bold text-foreground">
              Issued E-Prescription Provenance
            </h3>
            <span className="badge-rx">Pharmacist Gate: {eRxDetail.pharmacistReviewStatus}</span>
          </div>
          <p className="text-muted-foreground">
            {eRxDetail.provenanceLabel} · Ref {eRxDetail.providerReference}
          </p>
          <ul className="space-y-1">
            {eRxDetail.items.map((it, idx) => (
              <li key={idx} className="flex items-center gap-2 text-foreground">
                <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>
                  {it.name} {it.strength ?? ""} ×{it.quantity} — {it.instructions}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 pt-2">
            <a
              href={eRxDetail.authorizedDownloadPath}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost border border-border text-xs"
            >
              Download Authorized Record
            </a>
            <Link to="/prescriptions" className="btn-primary text-xs">
              Open in Prescriptions (Pharmacist Review)
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
