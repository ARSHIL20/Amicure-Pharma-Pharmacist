import { useState, type ChangeEvent, type FormEvent, type ReactElement } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Gift, PackageCheck, Upload, XCircle } from "lucide-react";
import { makeV4IdempotencyKey, v4Api } from "@/api/v4";

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read label image/PDF."));
    reader.readAsDataURL(file);
  });
}

export function V4DonationsPage(): ReactElement {
  const queryClient = useQueryClient();

  const [medicineName, setMedicineName] = useState("");
  const [packDescription, setPackDescription] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [sealIntact, setSealIntact] = useState(true);
  const [storageDeclaration, setStorageDeclaration] = useState("Stored cool and dry below 25C in original sealed blister/box");
  const [piiRemovedConfirmed, setPiiRemovedConfirmed] = useState(true);
  const [labelFile, setLabelFile] = useState<{ name: string; mime: "image/jpeg" | "image/png" | "application/pdf"; dataUrl: string } | null>(null);
  const [draftKey, setDraftKey] = useState(() => makeV4IdempotencyKey("don"));

  const [pickupTargetId, setPickupTargetId] = useState<string | null>(null);
  const [pickupRevision, setPickupRevision] = useState(1);
  const [ngoPartnerName, setNgoPartnerName] = useState("Prayagraj Community Care Dispensary");
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupWindow, setPickupWindow] = useState("Saturday 10:00-12:00 IST");

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: donations = [] } = useQuery({
    queryKey: ["v4", "donations"],
    queryFn: () => v4Api.listDonations(),
    retry: 0,
  });

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type)) {
      setErrorMsg("Label photo must be JPEG, PNG, or PDF.");
      return;
    }
    const dataUrl = await readAsDataUrl(file);
    setLabelFile({ name: file.name, mime: file.type as "image/jpeg" | "image/png" | "application/pdf", dataUrl });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      v4Api.createDonation(
        {
          medicineName: medicineName.trim(),
          packDescription: packDescription.trim(),
          batchNumber: batchNumber.trim(),
          expiryDate: new Date(`${expiryDate}T12:00:00.000Z`).toISOString(),
          quantity,
          sealIntact,
          storageDeclaration: storageDeclaration.trim(),
          piiRemovedConfirmed,
          labelFileName: labelFile?.name,
          labelMimeType: labelFile?.mime,
          labelContentBase64: labelFile?.dataUrl,
        },
        draftKey,
      ),
    onSuccess: (res) => {
      setErrorMsg(null);
      setNotice(
        res.donation.status === "REJECTED"
          ? `Donation blocked safely: ${res.donation.rejectionReason}`
          : "Donation submitted for licensed pharmacist/NGO screening (strictly non-tax charitable gift).",
      );
      setMedicineName("");
      setPackDescription("");
      setBatchNumber("");
      setLabelFile(null);
      setDraftKey(makeV4IdempotencyKey("don"));
      void queryClient.invalidateQueries({ queryKey: ["v4", "donations"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
    },
  });

  const pickupMutation = useMutation({
    mutationFn: () => {
      if (!pickupTargetId) throw new Error("Choose an approved donation first.");
      return v4Api.scheduleDonationPickup(pickupTargetId, {
        expectedRevision: pickupRevision,
        ngoPartnerName: ngoPartnerName.trim(),
        pickupAddress: pickupAddress.trim(),
        pickupWindow: pickupWindow.trim(),
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setNotice("Verified NGO pickup scheduled and handed to Rider logistics queue.");
      setPickupTargetId(null);
      void queryClient.invalidateQueries({ queryKey: ["v4", "donations"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <header className="space-y-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
          <Gift className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Community Medicine Donation Pilot (Non-Tax)</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Donate Sealed, Unexpired Medicines
        </h1>
        <p className="text-xs text-foreground/80">
          Only intact manufacturer-sealed packs within validity can be screened for verified partner NGOs. No blockchain tokens or tax deduction certificates are issued.
        </p>
      </header>

      <div className="rounded-xl border border-warning bg-surface p-3 text-xs text-foreground flex items-start gap-2">
        <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          <strong>Strict Safety &amp; Non-Tax Policy:</strong> Unsealed strips, expired packs, and opened syrups are automatically rejected/quarantined. Remove or obscure personal patient prescription stickers before pickup.
        </span>
      </div>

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

      <form onSubmit={handleSubmit} className="card p-5 space-y-4">
        <h2 className="font-heading text-base font-bold text-foreground">Submit Medicine Pack for Screening</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="don-med" className="block text-xs font-medium text-foreground/80 mb-1">
              Medicine Name &amp; Strength
            </label>
            <input
              id="don-med"
              type="text"
              value={medicineName}
              onChange={(e) => setMedicineName(e.target.value)}
              placeholder="e.g., Metformin 500mg SR"
              className="input-base w-full"
              required
            />
          </div>
          <div>
            <label htmlFor="don-pack" className="block text-xs font-medium text-foreground/80 mb-1">
              Pack Description
            </label>
            <input
              id="don-pack"
              type="text"
              value={packDescription}
              onChange={(e) => setPackDescription(e.target.value)}
              placeholder="e.g., 1 sealed strip x 15 tabs"
              className="input-base w-full"
              required
            />
          </div>
          <div>
            <label htmlFor="don-batch" className="block text-xs font-medium text-foreground/80 mb-1">
              Batch Number
            </label>
            <input
              id="don-batch"
              type="text"
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              placeholder="e.g., MET-402"
              className="input-base w-full"
              required
            />
          </div>
          <div>
            <label htmlFor="don-expiry" className="block text-xs font-medium text-foreground/80 mb-1">
              Printed Expiry Date
            </label>
            <input
              id="don-expiry"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="input-base w-full"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="don-qty" className="block text-xs font-medium text-foreground/80 mb-1">
              Quantity (Sealed Packs)
            </label>
            <input
              id="don-qty"
              type="number"
              min={1}
              max={200}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="input-base w-full"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer min-h-[44px] pt-4">
            <input
              type="checkbox"
              checked={sealIntact}
              onChange={(e) => setSealIntact(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span>Original manufacturer foil / carton seal is 100% intact</span>
          </label>
        </div>

        <div>
          <label htmlFor="don-storage" className="block text-xs font-medium text-foreground/80 mb-1">
            Storage Condition Declaration
          </label>
          <input
            id="don-storage"
            type="text"
            value={storageDeclaration}
            onChange={(e) => setStorageDeclaration(e.target.value)}
            className="input-base w-full"
            required
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer min-h-[44px]">
          <input
            type="checkbox"
            checked={piiRemovedConfirmed}
            onChange={(e) => setPiiRemovedConfirmed(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          <span>I confirm personal pharmacy labels containing patient details are removed or covered.</span>
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <label className="btn-secondary min-h-[44px] cursor-pointer text-xs inline-flex items-center gap-2">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{labelFile ? `Attached: ${labelFile.name}` : "Optional: Upload Pack/Seal Photo"}</span>
            <input type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => void handleFile(e)} className="sr-only" />
          </label>
        </div>

        <button type="submit" disabled={createMutation.isPending} className="btn-primary w-full min-h-[48px]">
          {createMutation.isPending ? "Submitting for Screening..." : "Submit Donation for Screening"}
        </button>
      </form>

      {pickupTargetId && (
        <section className="card p-5 space-y-3 border-primary bg-surface">
          <h2 className="font-heading text-base font-bold text-foreground">Schedule Partner NGO Pickup</h2>
          <input
            type="text"
            value={ngoPartnerName}
            onChange={(e) => setNgoPartnerName(e.target.value)}
            placeholder="NGO Dispensary Name"
            className="input-base w-full"
          />
          <input
            type="text"
            value={pickupAddress}
            onChange={(e) => setPickupAddress(e.target.value)}
            placeholder="Pickup Address"
            className="input-base w-full"
          />
          <input
            type="text"
            value={pickupWindow}
            onChange={(e) => setPickupWindow(e.target.value)}
            placeholder="Pickup Window"
            className="input-base w-full"
          />
          <div className="flex gap-2">
            <button type="button" onClick={() => pickupMutation.mutate()} className="btn-primary min-h-[44px]">
              Confirm NGO Pickup
            </button>
            <button type="button" onClick={() => setPickupTargetId(null)} className="btn-ghost min-h-[44px]">
              Cancel
            </button>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-heading text-base font-bold text-foreground">Your Medicine Donations</h2>
        {donations.length === 0 ? (
          <div className="card p-4 text-sm text-foreground/80">No donations recorded yet.</div>
        ) : (
          donations.map((d) => (
            <article key={d.id} className="card p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-foreground">
                    {d.medicineName} ({d.quantity}×) — <span className="text-primary">{d.status}</span>
                  </p>
                  <p className="text-xs text-foreground/80">
                    Batch {d.batchNumber} | Expires {d.expiryDate.slice(0, 10)} | Non-Tax Gift
                  </p>
                </div>
                {d.status === "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickupTargetId(d.id);
                      setPickupRevision(d.revision);
                    }}
                    className="btn-secondary min-h-[44px] text-xs inline-flex items-center gap-1"
                  >
                    <PackageCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Schedule Pickup</span>
                  </button>
                )}
              </div>
              {d.rejectionReason && <p className="text-xs text-danger">{d.rejectionReason}</p>}
              {d.acknowledgementText && (
                <p className="rounded-lg border border-primary bg-surface p-2 text-xs text-foreground">{d.acknowledgementText}</p>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
