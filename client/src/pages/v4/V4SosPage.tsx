import { useEffect, useState, type FormEvent, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  PhoneCall,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  V4_EMERGENCY_NUMBER,
  V4_REVIEWED_EMERGENCY_COPY,
  type V4SosCreateInput,
  type V4SosIncidentDto,
  type V4TriageAnswerChoice,
} from "@amicure/shared";
import { makeV4IdempotencyKey, v4Api } from "@/api/v4";
import { useAccessibilityStore } from "@/store/accessibility.store";
import { useAuthStore } from "@/store/auth.store";

const STATIC_PUBLIC_EMERGENCY = {
  emergencyNumber: V4_EMERGENCY_NUMBER,
  dialUri: `tel:${V4_EMERGENCY_NUMBER}`,
  reviewedCopy: V4_REVIEWED_EMERGENCY_COPY,
  partnerDispatchAvailable: false,
};

function statusTone(status: string): string {
  if (["ARRIVED", "SENT", "EN_ROUTE", "ACKNOWLEDGED"].includes(status)) {
    return "border-primary bg-surface text-foreground";
  }
  if (status === "FAILED" || status === "UNAVAILABLE") {
    return "border-danger bg-surface text-danger";
  }
  return "border-warning bg-surface text-foreground";
}

export function V4SosPage(): ReactElement {
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const preferredLanguage = useAccessibilityStore((s) => s.preferredLanguage);

  const [zonePinCode, setZonePinCode] = useState("211001");
  const [manualAddress, setManualAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [whatHappened, setWhatHappened] = useState("");
  const [isResponsive, setIsResponsive] = useState<V4TriageAnswerChoice>("SKIPPED");
  const [breathingNormally, setBreathingNormally] = useState<V4TriageAnswerChoice>("SKIPPED");

  const [shareLocationConfirmed, setShareLocationConfirmed] = useState(false);
  const [sharePassportFields, setSharePassportFields] = useState<
    Array<"bloodGroup" | "allergies" | "currentMedicines">
  >(["bloodGroup", "allergies"]);
  const [passportExpiresInMinutes, setPassportExpiresInMinutes] = useState(120);
  const [selectedFamilyContactIds, setSelectedFamilyContactIds] = useState<string[]>([]);
  const [familyLocationConsent, setFamilyLocationConsent] = useState(false);
  const [draftKey, setDraftKey] = useState(() => makeV4IdempotencyKey("sos"));

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerInfo, setBannerInfo] = useState<string | null>(null);

  const { data: publicInfo } = useQuery({
    queryKey: ["v4", "public-emergency-info"],
    queryFn: () => v4Api.getPublicEmergencyInfo(),
    retry: 0,
    staleTime: 60_000,
  });

  const resolvedInfo = publicInfo ?? STATIC_PUBLIC_EMERGENCY;
  const localeEntry =
    resolvedInfo.reviewedCopy[preferredLanguage] ?? resolvedInfo.reviewedCopy.en;

  const { data: passportBundle } = useQuery({
    queryKey: ["v4", "passport"],
    queryFn: () => v4Api.getPassport(),
    enabled: isAuthenticated,
    retry: 0,
  });

  const {
    data: incidents = [],
    isLoading: loadingIncidents,
    refetch: refetchIncidents,
  } = useQuery({
    queryKey: ["v4", "sos-incidents"],
    queryFn: () => v4Api.listSos(),
    enabled: isAuthenticated,
    retry: 0,
  });

  useEffect(() => {
    const contacts = passportBundle?.passport.familyContacts ?? [];
    if (contacts.length > 0 && selectedFamilyContactIds.length === 0) {
      setSelectedFamilyContactIds(contacts.map((c) => c.contactId));
    }
  }, [passportBundle, selectedFamilyContactIds.length]);

  const requestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus("Device GPS unavailable. Enter manual address and landmark below.");
      return;
    }
    setGpsStatus("Checking approximate GPS location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus(
          `GPS captured (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}). Verify manual address before submitting.`,
        );
      },
      () => {
        setGpsCoords(null);
        setGpsStatus("GPS denied or timed out. Manual address and landmark work without GPS.");
      },
      { timeout: 4000, maximumAge: 60_000 },
    );
  };

  const dispatchMutation = useMutation({
    mutationFn: async (payload: V4SosCreateInput) => v4Api.createSos(payload, draftKey),
    onSuccess: (res) => {
      setBannerError(null);
      setBannerInfo(
        res.replayed
          ? "Reconciled your existing SOS request safely without creating a duplicate dispatch."
          : "Partner SOS request recorded. Always call 112 directly if you cannot wait for partner confirmation.",
      );
      setDraftKey(makeV4IdempotencyKey("sos"));
      void queryClient.invalidateQueries({ queryKey: ["v4", "sos-incidents"] });
      void queryClient.invalidateQueries({ queryKey: ["v4", "passport"] });
    },
    onError: (err: Error) => {
      setBannerInfo(null);
      setBannerError(err.message);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (item: { id: string; revision: number }) => v4Api.cancelSos(item.id, item.revision),
    onSuccess: (updated) => {
      setBannerError(null);
      setBannerInfo(updated.cancelNotice ?? "Cancellation requested.");
      void queryClient.invalidateQueries({ queryKey: ["v4", "sos-incidents"] });
    },
    onError: (err: Error) => {
      setBannerInfo(null);
      setBannerError(err.message);
    },
  });

  const revokeConsentMutation = useMutation({
    mutationFn: (consentId: string) => v4Api.revokeConsent(consentId),
    onSuccess: () => {
      setBannerError(null);
      setBannerInfo("Emergency Passport access revoked immediately for this incident.");
      void queryClient.invalidateQueries({ queryKey: ["v4", "sos-incidents"] });
      void queryClient.invalidateQueries({ queryKey: ["v4", "passport"] });
    },
    onError: (err: Error) => {
      setBannerError(null);
      setBannerError(err.message);
    },
  });

  const togglePassportField = (field: "bloodGroup" | "allergies" | "currentMedicines") => {
    setSharePassportFields((prev) =>
      prev.includes(field) ? prev.filter((item) => item !== field) : [...prev, field],
    );
  };

  const toggleFamilyContact = (contactId: string) => {
    setSelectedFamilyContactIds((prev) =>
      prev.includes(contactId) ? prev.filter((c) => c !== contactId) : [...prev, contactId],
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    if (!shareLocationConfirmed) {
      setBannerError("Confirm explicit location-sharing consent before sending an SOS dispatch.");
      return;
    }
    dispatchMutation.mutate({
      zonePinCode: zonePinCode.trim(),
      manualAddress: manualAddress.trim(),
      landmark: landmark.trim() || undefined,
      gpsCoords,
      triage: {
        whatHappened: whatHappened.trim(),
        isResponsive,
        breathingNormally,
      },
      shareLocationConfirmed: true,
      sharePassportFields,
      passportExpiresInMinutes,
      selectedFamilyContactIds,
      familyLocationConsent,
    });
  };

  const familyContacts = passportBundle?.passport.familyContacts ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
        {/* Top Emergency 112 Action — ALWAYS works before login & when offline/GPS/AI fail */}
        <section
          aria-labelledby="sos-112-heading"
          className="card border-2 border-danger bg-surface p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 rounded-full bg-danger px-3 py-1 text-xs font-bold text-danger-foreground">
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                <span>National Emergency Access — Works Before Login &amp; Offline</span>
              </div>
              <h1 id="sos-112-heading" className="font-heading text-2xl font-bold text-foreground">
                Medical Emergency SOS (112)
              </h1>
              <p className="text-sm text-foreground">
                If someone is unconscious, has chest pain, severe bleeding, or trouble breathing,{" "}
                <strong>dial {resolvedInfo.emergencyNumber} directly</strong> using your phone dialer.
              </p>
              {preferredLanguage !== "en" && (
                <p className="text-xs text-foreground/80">
                  Reviewed {preferredLanguage.toUpperCase()} call label shown; clinical intake prompts stay in clinically reviewed English.
                </p>
              )}
            </div>
            {!isAuthenticated ? (
              <Link to="/login" className="btn-secondary bg-surface min-h-[44px]">
                Customer Sign In
              </Link>
            ) : (
              <Link to="/" className="btn-secondary bg-surface min-h-[44px]">
                Amicure Home
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={resolvedInfo.dialUri}
              data-testid="sos-call-112-link"
              className="btn-primary bg-danger text-danger-foreground hover:bg-danger/90 min-h-[48px] text-base font-bold inline-flex items-center gap-2 px-5"
            >
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
              <span>{localeEntry.call112Label}</span>
            </a>
            <div className="rounded-xl border border-danger bg-surface px-4 py-2.5 text-sm font-bold tabular-nums text-foreground">
              Emergency Number: <span className="text-danger">{resolvedInfo.emergencyNumber}</span>
            </div>
          </div>

          <p className="text-xs text-foreground/85">
            Amicure never places automatic calls on your behalf and never marks a responder confirmed without partner verification.
          </p>
        </section>

        {!isAuthenticated ? (
          <section className="card p-5 space-y-3">
            <h2 className="font-heading text-lg font-bold text-foreground">
              Sign in for Partner Ambulance Standby &amp; Emergency Passport
            </h2>
            <p className="text-sm text-foreground/90">
              Your Emergency 112 call link above stays available immediately without signing in. Sign in with your customer account only if you want to dispatch an active Prayagraj partner unit (PINs 211001–211003), share Emergency Passport fields, or notify emergency contacts.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/login" state={{ from: { pathname: "/sos" } }} className="btn-primary min-h-[44px]">
                Sign In to Continue Partner SOS
              </Link>
              <Link to="/" className="btn-secondary bg-surface min-h-[44px]">
                Back to Amicure Home
              </Link>
            </div>
          </section>
        ) : (
          <>
            {bannerError && (
              <div
                role="alert"
                className="rounded-xl border border-danger bg-surface px-4 py-3 text-sm font-medium text-danger flex items-start gap-2"
              >
                <XCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{bannerError}</span>
              </div>
            )}
            {bannerInfo && (
              <div
                role="status"
                className="rounded-xl border border-primary bg-surface px-4 py-3 text-sm text-foreground flex items-start gap-2"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-primary" aria-hidden="true" />
                <span>{bannerInfo}</span>
              </div>
            )}

            {!resolvedInfo.partnerDispatchAvailable ? (
              <section className="card p-5 space-y-2 border-warning bg-surface">
                <h2 className="font-heading text-base font-bold text-foreground">
                  Partner Dispatch Pilot Currently Disabled
                </h2>
                <p className="text-sm text-foreground/90">
                  <code>FLAG_V4_SOS</code> is turned off on this environment (missing verified EMS partner adapter). Call <strong>112</strong> directly above or update your <Link to="/care/passport" className="text-primary underline font-semibold">Emergency Passport</Link>.
                </p>
              </section>
            ) : (
              <form onSubmit={handleSubmit} className="card p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <h2 className="font-heading text-lg font-bold text-foreground">
                      Request Amicure Partner Assistance (Active Zone Pilot)
                    </h2>
                    <p className="text-xs text-foreground/80">
                      Active EMS pilot PINs: 211001, 211002, 211003. Works manually without GPS or AI.
                    </p>
                  </div>
                  <Link to="/care/passport" className="btn-secondary min-h-[44px] text-xs">
                    Edit Emergency Passport
                  </Link>
                </div>

                {/* Location + Manual Fallback */}
                <fieldset className="space-y-3">
                  <legend className="text-sm font-semibold text-foreground">
                    1. Pickup Location (Manual Entry Always Editable)
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="sos-pin" className="block text-xs font-medium text-foreground/80 mb-1">
                        Zone PIN Code
                      </label>
                      <input
                        id="sos-pin"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={zonePinCode}
                        onChange={(e) => setZonePinCode(e.target.value)}
                        className="input-base w-full"
                        required
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-end">
                      <button
                        type="button"
                        onClick={requestGps}
                        className="btn-secondary w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-xs"
                      >
                        <LocateFixed className="h-4 w-4" aria-hidden="true" />
                        <span>Optional: Attach Current GPS</span>
                      </button>
                    </div>
                  </div>
                  {gpsStatus && <p className="text-xs text-foreground/80">{gpsStatus}</p>}
                  <div>
                    <label htmlFor="sos-address" className="block text-xs font-medium text-foreground/80 mb-1">
                      Manual House / Street Address *
                    </label>
                    <input
                      id="sos-address"
                      type="text"
                      value={manualAddress}
                      onChange={(e) => setManualAddress(e.target.value)}
                      placeholder="e.g., 24 Thornhill Road, Civil Lines, Prayagraj"
                      className="input-base w-full"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="sos-landmark" className="block text-xs font-medium text-foreground/80 mb-1">
                      Nearby Landmark (Optional)
                    </label>
                    <input
                      id="sos-landmark"
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="e.g., Opposite Park Gate / Green Pharmacy"
                      className="input-base w-full"
                    />
                  </div>
                </fieldset>

                {/* Skippable Triage Prompts */}
                <fieldset className="space-y-3 border-t border-border pt-4">
                  <legend className="text-sm font-semibold text-foreground">
                    2. Quick Condition Details (Optional — Skip Anytime)
                  </legend>
                  <div>
                    <label htmlFor="sos-what" className="block text-xs font-medium text-foreground/80 mb-1">
                      What happened? (Optional)
                    </label>
                    <input
                      id="sos-what"
                      type="text"
                      value={whatHappened}
                      onChange={(e) => setWhatHappened(e.target.value)}
                      placeholder="Leave blank if rushing"
                      className="input-base w-full"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span className="block text-xs font-medium text-foreground/80 mb-1">
                        Is the person responsive?
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(["YES", "NO", "UNSURE", "SKIPPED"] as const).map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => setIsResponsive(choice)}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-medium min-h-[44px] ${
                              isResponsive === choice
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-surface text-foreground"
                            }`}
                          >
                            {choice}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-foreground/80 mb-1">
                        Breathing normally?
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(["YES", "NO", "UNSURE", "SKIPPED"] as const).map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => setBreathingNormally(choice)}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-medium min-h-[44px] ${
                              breathingNormally === choice
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-surface text-foreground"
                            }`}
                          >
                            {choice}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </fieldset>

                {/* Scoped Passport Share + Decoupled Family Alerts */}
                <fieldset className="space-y-3 border-t border-border pt-4">
                  <legend className="text-sm font-semibold text-foreground">
                    3. Scoped Emergency Passport &amp; Family Notifications
                  </legend>
                  <div className="rounded-xl border border-border bg-surface p-3 space-y-2">
                    <p className="text-xs font-semibold text-foreground">
                      Share with Assigned Medical Responder (Time-Limited, Revocable):
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {(
                        [
                          ["bloodGroup", "Blood Group"],
                          ["allergies", "Allergies"],
                          ["currentMedicines", "Current Medicines"],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="inline-flex items-center gap-2 text-xs cursor-pointer min-h-[44px]">
                          <input
                            type="checkbox"
                            checked={sharePassportFields.includes(key)}
                            onChange={() => togglePassportField(key)}
                            className="h-4 w-4 accent-primary"
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                      <select
                        aria-label="Passport share duration"
                        value={passportExpiresInMinutes}
                        onChange={(e) => setPassportExpiresInMinutes(Number(e.target.value))}
                        className="input-base text-xs py-1"
                      >
                        <option value={60}>Expires in 60 min</option>
                        <option value={120}>Expires in 2 hours</option>
                        <option value={240}>Expires in 4 hours</option>
                      </select>
                    </div>
                  </div>

                  {familyContacts.length > 0 && (
                    <div className="rounded-xl border border-border bg-surface p-3 space-y-2">
                      <p className="text-xs font-semibold text-foreground">
                        Notify Emergency Family Contacts (Passport Data NEVER Sent to Family):
                      </p>
                      <div className="flex flex-wrap gap-3">
                        {familyContacts.map((c) => (
                          <label key={c.contactId} className="inline-flex items-center gap-2 text-xs cursor-pointer min-h-[44px]">
                            <input
                              type="checkbox"
                              checked={selectedFamilyContactIds.includes(c.contactId)}
                              onChange={() => toggleFamilyContact(c.contactId)}
                              className="h-4 w-4 accent-primary"
                            />
                            <span>
                              {c.name} ({c.relation})
                            </span>
                          </label>
                        ))}
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs text-foreground/80 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={familyLocationConsent}
                          onChange={(e) => setFamilyLocationConsent(e.target.checked)}
                          className="h-4 w-4 accent-primary"
                        />
                        <span>Include location address in family alert SMS</span>
                      </label>
                    </div>
                  )}
                </fieldset>

                {/* Explicit Confirmation Gate */}
                <label className="flex items-start gap-2.5 rounded-xl border border-primary bg-surface p-3 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareLocationConfirmed}
                    onChange={(e) => setShareLocationConfirmed(e.target.checked)}
                    className="h-4 w-4 mt-0.5 accent-primary"
                  />
                  <span>
                    I explicitly confirm sharing this address and selected emergency information with Amicure partner dispatchers. I understand this does not auto-dial 112 and partner confirmation appears separately when assigned.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={dispatchMutation.isPending}
                  className="btn-primary w-full min-h-[48px] text-sm font-bold"
                >
                  {dispatchMutation.isPending
                    ? "Sending SOS Request (Safe Idempotent Retry Ready)..."
                    : "Confirm & Request Partner SOS Assistance"}
                </button>
              </form>
            )}

            {/* Active SOS Tracking & Reconcile Cards */}
            <section className="space-y-3" aria-labelledby="sos-incidents-heading">
              <div className="flex items-center justify-between gap-2">
                <h2 id="sos-incidents-heading" className="font-heading text-lg font-bold text-foreground">
                  Your SOS Incidents &amp; Responder Confirmation
                </h2>
                <button
                  type="button"
                  onClick={() => void refetchIncidents()}
                  className="btn-ghost text-xs inline-flex items-center gap-1 min-h-[44px]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reconcile Status</span>
                </button>
              </div>

              {loadingIncidents ? (
                <div className="card p-5 text-sm text-foreground/80">Loading SOS status...</div>
              ) : incidents.length === 0 ? (
                <div className="card p-5 text-sm text-foreground/80">
                  No active Amicure SOS dispatch requests on this account.
                </div>
              ) : (
                incidents.map((incident: V4SosIncidentDto) => (
                  <article key={incident.id} className="card p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                      <div>
                        <p className="text-sm font-bold text-foreground" data-testid={`sos-summary-${incident.id}`}>
                          {incident.responderSummary}
                        </p>
                        <p className="text-xs text-foreground/80">
                          PIN {incident.zonePinCode} — {incident.manualAddress}
                          {incident.landmark ? ` (${incident.landmark})` : ""}
                        </p>
                      </div>
                      <span className="rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold tabular-nums">
                        rev v{incident.revision}
                      </span>
                    </div>

                    {/* Independent Ambulance / Doctor / Family Cards */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className={`rounded-xl border p-3 ${statusTone(incident.ambulanceStatus)}`}>
                        <p className="text-xs font-bold uppercase tracking-wide">Ambulance Dispatch</p>
                        <p className="text-sm font-semibold mt-0.5">{incident.ambulanceStatus}</p>
                        <p className="text-xs mt-1">{incident.ambulanceDetail ?? localeEntry.noConfirmedResponder}</p>
                      </div>
                      <div className={`rounded-xl border p-3 ${statusTone(incident.doctorStatus)}`}>
                        <p className="text-xs font-bold uppercase tracking-wide">Doctor Callback</p>
                        <p className="text-sm font-semibold mt-0.5">{incident.doctorStatus}</p>
                        <p className="text-xs mt-1">{incident.doctorDetail ?? "Standby queue"}</p>
                      </div>
                    </div>

                    {incident.familyAlerts.length > 0 && (
                      <div className="rounded-xl border border-border bg-surface p-3 space-y-1.5">
                        <p className="text-xs font-bold text-foreground">
                          Family Alerts (Medical Passport Never Attached)
                        </p>
                        {incident.familyAlerts.map((alert) => (
                          <div key={alert.contactId} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span>
                              {alert.contactName} — <span className="text-foreground/80">{alert.detail}</span>
                            </span>
                            <span className={`rounded-full border px-2 py-0.5 font-semibold ${statusTone(alert.status)}`}>
                              {alert.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {incident.passportConsent && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
                        <div className="flex items-start gap-2 text-xs">
                          <UserCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                          <div>
                            <p className="font-semibold text-foreground">
                              Emergency Passport Share: {incident.passportConsent.state}
                            </p>
                            <p className="text-foreground/80">
                              Fields: {incident.passportConsent.sharedFields.join(", ")} (Expires{" "}
                              {new Date(incident.passportConsent.expiresAt).toLocaleTimeString()})
                            </p>
                          </div>
                        </div>
                        {incident.passportConsent.state === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => revokeConsentMutation.mutate(incident.passportConsent!.consentId)}
                            disabled={revokeConsentMutation.isPending}
                            className="btn-secondary min-h-[44px] text-xs inline-flex items-center gap-1"
                          >
                            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Revoke Passport Access</span>
                          </button>
                        )}
                      </div>
                    )}

                    {incident.cancelRequested ? (
                      <div className="rounded-xl border border-warning bg-surface p-3 text-xs text-foreground flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{incident.cancelNotice}</span>
                      </div>
                    ) : (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            cancelMutation.mutate({ id: incident.id, revision: incident.revision })
                          }
                          disabled={cancelMutation.isPending}
                          className="btn-ghost text-xs text-danger min-h-[44px]"
                        >
                          Request Dispatch Cancellation
                        </button>
                      </div>
                    )}
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
