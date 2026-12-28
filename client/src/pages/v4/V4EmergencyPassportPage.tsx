import { useEffect, useState, type FormEvent, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Eye,
  HeartPulse,
  Plus,
  Shield,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import type { V4FamilyContact, V4PassportEntry } from "@amicure/shared";
import { v4Api } from "@/api/v4";

const TODAY_DATE = () => new Date().toISOString().slice(0, 10);

export function V4EmergencyPassportPage(): ReactElement {
  const queryClient = useQueryClient();

  const [bloodValue, setBloodValue] = useState("");
  const [bloodSource, setBloodSource] = useState<"PATIENT_ENTERED" | "VERIFIED_RECORD">("PATIENT_ENTERED");
  const [bloodUnknown, setBloodUnknown] = useState(true);

  const [allergies, setAllergies] = useState<V4PassportEntry[]>([]);
  const [newAllergy, setNewAllergy] = useState("");

  const [medicines, setMedicines] = useState<V4PassportEntry[]>([]);
  const [newMedicine, setNewMedicine] = useState("");

  const [familyContacts, setFamilyContacts] = useState<V4FamilyContact[]>([]);
  const [contactName, setContactName] = useState("");
  const [contactRelation, setContactRelation] = useState("Family");
  const [contactPhone, setContactPhone] = useState("");

  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["v4", "passport"],
    queryFn: () => v4Api.getPassport(),
  });

  useEffect(() => {
    if (!data) return;
    setBloodValue(data.passport.bloodGroup.value);
    setBloodSource(data.passport.bloodGroup.source);
    setBloodUnknown(data.passport.bloodGroup.unknown);
    setAllergies(data.passport.allergies);
    setMedicines(data.passport.currentMedicines);
    setFamilyContacts(data.passport.familyContacts);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      v4Api.savePassport({
        bloodGroup: { value: bloodValue.trim(), source: bloodSource, unknown: bloodUnknown },
        allergies,
        currentMedicines: medicines,
        familyContacts,
      }),
    onSuccess: () => {
      setErrorMsg(null);
      setMessage("Emergency Passport saved privately on server.");
      void queryClient.invalidateQueries({ queryKey: ["v4", "passport"] });
    },
    onError: (err: Error) => {
      setMessage(null);
      setErrorMsg(err.message);
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (consentId: string) => v4Api.revokeConsent(consentId),
    onSuccess: () => {
      setErrorMsg(null);
      setMessage("Consent grant revoked immediately. Future responder reads are blocked.");
      void queryClient.invalidateQueries({ queryKey: ["v4", "passport"] });
    },
    onError: (err: Error) => {
      setMessage(null);
      setErrorMsg(err.message);
    },
  });

  const addAllergy = () => {
    if (!newAllergy.trim()) return;
    setAllergies((prev) => [
      ...prev,
      { label: newAllergy.trim(), source: "PATIENT_ENTERED", updatedAt: TODAY_DATE(), unknown: false },
    ]);
    setNewAllergy("");
  };

  const addMedicine = () => {
    if (!newMedicine.trim()) return;
    setMedicines((prev) => [
      ...prev,
      { label: newMedicine.trim(), source: "PATIENT_ENTERED", updatedAt: TODAY_DATE(), unknown: false },
    ]);
    setNewMedicine("");
  };

  const addFamilyContact = () => {
    if (!contactName.trim() || contactPhone.trim().length < 4) return;
    const digits = contactPhone.trim().replace(/\s+/g, "");
    const maskedPhone = digits.length > 4 ? `******${digits.slice(-4)}` : digits;
    setFamilyContacts((prev) => [
      ...prev,
      {
        contactId: `fam-${Date.now()}-${prev.length + 1}`,
        name: contactName.trim(),
        relation: contactRelation.trim() || "Family",
        maskedPhone,
      },
    ]);
    setContactName("");
    setContactPhone("");
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
            <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Emergency Medical Passport</span>
          </div>
          <h1 className="font-heading text-2xl font-bold text-foreground">
            Emergency Passport &amp; Scoped Access
          </h1>
          <p className="text-xs text-foreground/80">
            Every entry shows its source and date. Shared ONLY when you authorize an SOS dispatch, and never saved in browser storage or sent to family SMS alerts.
          </p>
        </div>
        <Link to="/sos" className="btn-secondary min-h-[44px]">
          Open SOS Emergency Page
        </Link>
      </header>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-danger bg-surface p-3 text-sm font-medium text-danger flex items-center gap-2">
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
      {message && (
        <div role="status" className="rounded-xl border border-primary bg-surface p-3 text-sm text-foreground flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}

      {isLoading ? (
        <div className="card p-5 text-sm text-foreground/80">Loading emergency passport...</div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Blood Group */}
          <section className="card p-5 space-y-3">
            <h2 className="font-heading text-base font-bold text-foreground">Blood Group</h2>
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Blood group"
                value={bloodUnknown ? "" : bloodValue}
                disabled={bloodUnknown}
                onChange={(e) => {
                  setBloodValue(e.target.value);
                  setBloodUnknown(e.target.value === "");
                }}
                className="input-base min-w-[140px]"
              >
                <option value="">Select group</option>
                {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  checked={bloodUnknown}
                  onChange={(e) => setBloodUnknown(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Unknown / Prefer not to state</span>
              </label>
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-foreground/80">
                Source: {bloodSource === "VERIFIED_RECORD" ? "Verified Record" : "Patient-Entered"}
              </span>
            </div>
          </section>

          {/* Allergies */}
          <section className="card p-5 space-y-3">
            <h2 className="font-heading text-base font-bold text-foreground">Known Allergies</h2>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newAllergy}
                onChange={(e) => setNewAllergy(e.target.value)}
                placeholder="e.g., Penicillin, Sulfa drugs, Peanuts"
                className="input-base flex-1 min-w-[180px]"
              />
              <button type="button" onClick={addAllergy} className="btn-secondary min-h-[44px] inline-flex items-center gap-1">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Allergy</span>
              </button>
            </div>
            {allergies.length === 0 ? (
              <p className="text-xs text-foreground/80">No allergies listed yet.</p>
            ) : (
              <ul className="space-y-2">
                {allergies.map((a, idx) => (
                  <li key={`${a.label}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs">
                    <div>
                      <span className="font-semibold text-foreground">{a.label}</span>{" "}
                      <span className="text-foreground/80">
                        ({a.source === "VERIFIED_RECORD" ? "Verified Record" : "Patient-Entered"}, {a.updatedAt})
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${a.label}`}
                      onClick={() => setAllergies((prev) => prev.filter((_, i) => i !== idx))}
                      className="btn-ghost p-2 text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Current Medicines */}
          <section className="card p-5 space-y-3">
            <h2 className="font-heading text-base font-bold text-foreground">Current Medicines</h2>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newMedicine}
                onChange={(e) => setNewMedicine(e.target.value)}
                placeholder="e.g., Metformin 500mg once daily"
                className="input-base flex-1 min-w-[180px]"
              />
              <button type="button" onClick={addMedicine} className="btn-secondary min-h-[44px] inline-flex items-center gap-1">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Medicine</span>
              </button>
            </div>
            {medicines.length === 0 ? (
              <p className="text-xs text-foreground/80">No current medicines listed.</p>
            ) : (
              <ul className="space-y-2">
                {medicines.map((m, idx) => (
                  <li key={`${m.label}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs">
                    <div>
                      <span className="font-semibold text-foreground">{m.label}</span>{" "}
                      <span className="text-foreground/80">
                        ({m.source === "VERIFIED_RECORD" ? "Verified Record" : "Patient-Entered"}, {m.updatedAt})
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${m.label}`}
                      onClick={() => setMedicines((prev) => prev.filter((_, i) => i !== idx))}
                      className="btn-ghost p-2 text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Family Contacts (Decoupled from Passport) */}
          <section className="card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="font-heading text-base font-bold text-foreground">
                Emergency Family Contacts (Alert Only — No Clinical Passport Sent)
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Contact Name"
                className="input-base"
              />
              <input
                type="text"
                value={contactRelation}
                onChange={(e) => setContactRelation(e.target.value)}
                placeholder="Relation (e.g., Sister)"
                className="input-base"
              />
              <div className="flex gap-2">
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Phone (last 4 kept masked)"
                  className="input-base flex-1 min-w-0"
                />
                <button type="button" onClick={addFamilyContact} className="btn-secondary min-h-[44px] px-3">
                  Add
                </button>
              </div>
            </div>
            {familyContacts.map((c) => (
              <div key={c.contactId} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs">
                <span>
                  <strong>{c.name}</strong> ({c.relation}) — {c.maskedPhone}
                </span>
                <button
                  type="button"
                  onClick={() => setFamilyContacts((prev) => prev.filter((x) => x.contactId !== c.contactId))}
                  className="btn-ghost p-2 text-danger"
                  aria-label={`Remove ${c.name}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </section>

          {/* Exact Preview Responders Will See */}
          <section className="card p-5 space-y-2 border-primary bg-surface">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Eye className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Preview: Exact Responder View (When Authorized)</span>
            </div>
            <p className="text-xs text-foreground/80">
              Blood Group: <strong>{bloodUnknown || !bloodValue ? "Unknown" : bloodValue}</strong> | Allergies:{" "}
              <strong>{allergies.length ? allergies.map((a) => a.label).join(", ") : "None listed"}</strong> | Medicines:{" "}
              <strong>{medicines.length ? medicines.map((m) => m.label).join(", ") : "None listed"}</strong>
            </p>
          </section>

          <button type="submit" disabled={saveMutation.isPending} className="btn-primary w-full min-h-[48px]">
            {saveMutation.isPending ? "Saving Emergency Passport..." : "Save Emergency Passport"}
          </button>
        </form>
      )}

      {/* Consent Access History */}
      <section className="card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="font-heading text-base font-bold text-foreground">
            Passport Consent &amp; Responder Access History
          </h2>
        </div>
        {(data?.consents ?? []).length === 0 ? (
          <p className="text-xs text-foreground/80">No responder passport shares recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {(data?.consents ?? []).map((grant) => (
              <div key={grant.consentId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs">
                <div>
                  <p className="font-semibold text-foreground">
                    {grant.responderLabel} — <span className="text-primary">{grant.state}</span>
                  </p>
                  <p className="text-foreground/80">
                    Fields: {grant.sharedFields.join(", ")} | Accesses logged: {grant.accessHistory.length}
                  </p>
                </div>
                {grant.state === "ACTIVE" && (
                  <button
                    type="button"
                    onClick={() => revokeMutation.mutate(grant.consentId)}
                    className="btn-secondary min-h-[44px] text-xs"
                  >
                    Revoke Consent
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
