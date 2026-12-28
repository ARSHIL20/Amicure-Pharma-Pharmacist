import { useState, type ChangeEvent, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  FileCheck,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  ShoppingBag,
  Upload,
} from "lucide-react";
import type { V3PrescriptionSummaryDto } from "@amicure/shared";
import { v3Api } from "@/api/v3";
import { getPharmacies } from "@/api/pharmacies";
import { useCartStore } from "@/store/cart.store";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

export function V3PrescriptionsPage(): ReactElement {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setPharmacy, addItem, clearCart } = useCartStore();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [rotationDeg, setRotationDeg] = useState<0 | 90 | 180 | 270>(0);
  const [purpose, setPurpose] = useState("Registered pharmacist verification for dispensing");
  const [parentRxId, setParentRxId] = useState<string | undefined>(undefined);
  const [clarifications, setClarifications] = useState<Record<string, string>>({});
  const [pickedQty, setPickedQty] = useState<Record<string, number>>({});
  const [selectedStoreId, setSelectedStoreId] = useState<string>("");
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  const { data: prescriptions = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["v3", "prescriptions"],
    queryFn: () => v3Api.listPrescriptions(),
  });

  const { data: pharmaciesData } = useQuery({
    queryKey: ["v3", "pharmacies-for-rx"],
    queryFn: () => getPharmacies({ status: "APPROVED", limit: 20 }),
  });
  const activeStores = pharmaciesData?.data ?? [];

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile || !previewDataUrl) {
        throw new Error("Please select or capture a JPEG, PNG, or PDF prescription first.");
      }
      const mime = selectedFile.type as "image/jpeg" | "image/png" | "application/pdf";
      return v3Api.uploadPrescription({
        fileName: selectedFile.name,
        declaredMimeType: mime,
        contentBase64: previewDataUrl,
        purpose,
        rotationDeg,
        parentPrescriptionId: parentRxId,
      });
    },
    onSuccess: (res) => {
      setStatusError(null);
      setStatusSuccess(
        res.ocrJob.status === "FAILED"
          ? "Uploaded safely. Automated OCR could not read this scan, and manual pharmacist review remains available."
          : `Uploaded revision v${res.prescription.currentRevision}. OCR extracted candidates; pharmacist verification remains pending.`,
      );
      setSelectedFile(null);
      setPreviewDataUrl(null);
      setRotationDeg(0);
      setParentRxId(undefined);
      void queryClient.invalidateQueries({ queryKey: ["v3", "prescriptions"] });
    },
    onError: (err: Error) => {
      setStatusSuccess(null);
      setStatusError(err.message);
    },
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => v3Api.retryOcr(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["v3", "prescriptions"] }),
    onError: (err: Error) => setStatusError(err.message),
  });

  const clarifyMutation = useMutation({
    mutationFn: (input: { rxId: string; candidateId: string; note: string }) =>
      v3Api.clarifyCandidate(input.rxId, input.candidateId, input.note),
    onSuccess: () => {
      setStatusSuccess("Clarification note saved for the reviewing pharmacist.");
      void queryClient.invalidateQueries({ queryKey: ["v3", "prescriptions"] });
    },
    onError: (err: Error) => setStatusError(err.message),
  });

  const addApprovedMutation = useMutation({
    mutationFn: async (rx: V3PrescriptionSummaryDto) => {
      const storeId = selectedStoreId || activeStores[0]?._id;
      if (!storeId) throw new Error("No active verified pharmacy found to validate stock.");
      const picks = rx.latestRevision.approvedItems
        .map((item) => ({
          medicineId: item.medicineId,
          quantity: pickedQty[item.medicineId] ?? item.approvedQuantity,
          name: item.name,
        }))
        .filter((p) => p.quantity > 0);
      if (picks.length === 0) throw new Error("Select at least one approved medicine quantity.");

      const validation = await v3Api.selectApprovedToCart(rx.id, {
        storeId,
        items: picks.map((p) => ({ medicineId: p.medicineId, quantity: p.quantity })),
      });
      const storeObj = activeStores.find((s) => s._id === storeId);
      clearCart();
      if (storeObj) {
        setPharmacy({ id: storeObj._id, name: storeObj.name, pinCode: storeObj.pinCode });
      }
      for (const line of validation.cart.lines) {
        if (line.issue === "NONE") {
          addItem({
            medicineId: line.medicineId,
            name: line.name,
            price: line.sellingPaise / 100,
            mrp: line.mrpPaise ? line.mrpPaise / 100 : undefined,
            quantity: line.quantity,
            maxAvailable: line.quantity,
            rxRequired: line.rxRequired,
            ddiCovered: line.ddiCovered,
            packSize: line.packSize,
          });
        }
      }
      return rx.id;
    },
    onSuccess: () => navigate("/cart"),
    onError: (err: Error) => setStatusError(err.message),
  });

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setStatusError(null);
    if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type)) {
      setStatusError("Accepted formats: JPEG, PNG, or PDF (max 8 MB).");
      return;
    }
    if (file.size > 8 * 1024 * 1024 || file.size < 1024) {
      setStatusError("File must be between 1 KB and 8 MB.");
      return;
    }
    setSelectedFile(file);
    setRotationDeg(0);
    setPreviewDataUrl(await fileToBase64(file));
  };

  const openAuthorizedDownload = async (rxId: string) => {
    try {
      const link = await v3Api.getPrescriptionDownloadLink(rxId);
      window.open(link.downloadPath, "_blank", "noopener,noreferrer");
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Could not open private document.");
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 animate-fade-in">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <FileCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Assisted Prescription Upload & Revisions</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Prescriptions & OCR Assistance
        </h1>
        <p className="text-sm text-muted-foreground">
          Uploads stay in private storage and are reviewed only by registered pharmacists. Automated
          OCR extracts candidate lines to help you review — OCR never approves medicines or replaces
          pharmacist verification.
        </p>
      </header>

      {statusError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-card border border-danger/30 bg-danger/10 p-4 text-sm text-danger"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusError}</span>
        </div>
      )}

      {statusSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-card border border-primary/30 bg-primary/10 p-4 text-sm text-primary"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusSuccess}</span>
        </div>
      )}

      {/* Upload Form Card */}
      <section className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold text-foreground">
            {parentRxId ? "Upload New Revision (Invalidates Prior Approval)" : "Upload Prescription"}
          </h2>
          {parentRxId && (
            <button
              type="button"
              onClick={() => setParentRxId(undefined)}
              className="btn-ghost text-xs"
            >
              Cancel revision
            </button>
          )}
        </div>

        <p className="rounded-button border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          <strong>Purpose & access:</strong> Used strictly to verify dispensing eligibility. Only
          assigned verified pharmacists and you can access the private document. Accepted: JPEG,
          PNG, or PDF between 1 KB and 8 MB.
        </p>

        <div className="flex flex-wrap gap-3">
          <label className="btn-secondary cursor-pointer touch-target">
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>Capture / Choose File</span>
            <input
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              capture="environment"
              className="sr-only"
              onChange={(e) => void handleFileChange(e)}
            />
          </label>

          {selectedFile?.type.startsWith("image/") && (
            <button
              type="button"
              onClick={() => setRotationDeg((d) => ((d + 90) % 360) as 0 | 90 | 180 | 270)}
              className="btn-ghost border border-border touch-target"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              <span>Rotate ({rotationDeg}°)</span>
            </button>
          )}
        </div>

        {previewDataUrl && selectedFile?.type.startsWith("image/") && (
          <div className="flex justify-center overflow-hidden rounded-card border border-border bg-muted/30 p-4">
            <img
              src={previewDataUrl}
              alt="Prescription upload preview"
              style={{ transform: `rotate(${rotationDeg}deg)` }}
              className="max-h-64 rounded-button object-contain transition-transform duration-150"
            />
          </div>
        )}

        {selectedFile && !selectedFile.type.startsWith("image/") && (
          <p className="text-xs font-mono text-foreground">Selected PDF: {selectedFile.name}</p>
        )}

        <div>
          <label htmlFor="rx-purpose" className="mb-1.5 block text-xs font-semibold text-foreground">
            Upload purpose
          </label>
          <input
            id="rx-purpose"
            type="text"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            className="input-base"
          />
        </div>

        <button
          type="button"
          disabled={!selectedFile || uploadMutation.isPending}
          onClick={() => uploadMutation.mutate()}
          className="btn-primary w-full sm:w-auto touch-target"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>{uploadMutation.isPending ? "Uploading & scanning…" : "Upload Prescription"}</span>
        </button>
      </section>

      {/* Prescriptions List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Your Prescriptions & OCR Candidates
          </h2>
          <button type="button" onClick={() => void refetch()} className="btn-ghost text-xs">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {isLoading && (
          <div className="space-y-3" aria-busy="true">
            <div className="skeleton h-28 w-full rounded-card" />
            <div className="skeleton h-28 w-full rounded-card" />
          </div>
        )}

        {isError && (
          <div className="card p-5 text-center text-sm text-danger">
            Failed to load prescriptions.{" "}
            <button type="button" onClick={() => void refetch()} className="underline">
              Try again
            </button>
          </div>
        )}

        {!isLoading && !isError && prescriptions.length === 0 && (
          <div className="card p-8 text-center text-sm text-muted-foreground">
            No V3 prescriptions uploaded yet. Upload an image or PDF above to begin.
          </div>
        )}

        {prescriptions.map((rx) => (
          <article key={rx.id} className="card space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <p className="text-xs font-mono text-muted-foreground">
                  {rx.sourceLabel} · Revision v{rx.currentRevision}
                </p>
                <h3 className="font-heading text-base font-bold text-foreground">
                  {rx.latestRevision.fileName}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">{rx.verificationNotice}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge bg-muted text-foreground border border-border">
                  OCR: {rx.ocrStatus}
                </span>
                <span
                  className={
                    rx.reviewStatus === "APPROVED"
                      ? "badge-success"
                      : rx.reviewStatus === "REJECTED"
                        ? "badge-danger"
                        : "badge-rx"
                  }
                >
                  Review: {rx.reviewStatus}
                </span>
              </div>
            </div>

            {rx.approvalInvalidated && (
              <div className="flex items-start gap-2 rounded-button border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Previous pharmacist approval was invalidated when revision v{rx.currentRevision} was
                  submitted. Re-verification is required before ordering Rx items.
                </span>
              </div>
            )}

            {rx.latestRevision.clarificationRequest && (
              <div className="rounded-button border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                <strong>Pharmacist request:</strong> {rx.latestRevision.clarificationRequest}
              </div>
            )}

            {/* OCR Candidates kept strictly separate from Approved Items */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Extracted OCR Candidates (Pending Pharmacist Verification)
              </h4>
              {rx.ocrStatus === "FAILED" && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-button border border-danger/20 bg-danger/5 p-3 text-xs text-danger">
                  <span>
                    OCR could not extract text clearly. Manual pharmacist review stays active.
                  </span>
                  <button
                    type="button"
                    onClick={() => retryMutation.mutate(rx.id)}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    Retry OCR
                  </button>
                </div>
              )}

              {rx.latestRevision.candidates.map((cand) => (
                <div
                  key={cand.candidateId}
                  className="rounded-button border border-border bg-muted/20 p-3 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{cand.rawText}</span>
                    <div className="flex gap-1.5">
                      {cand.lowConfidence && <span className="badge-rx">Low confidence</span>}
                      {cand.unmatched && <span className="badge-danger">Unmatched</span>}
                    </div>
                  </div>
                  <p className="text-muted-foreground">
                    Strength: {cand.strength ?? "Not detected"} · Form:{" "}
                    {cand.dosageForm ?? "Not detected"} · Qty: {cand.quantity ?? "—"}
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      placeholder="Add optional clarification note for pharmacist…"
                      aria-label={`Clarification for ${cand.rawText}`}
                      value={clarifications[cand.candidateId] ?? cand.customerClarification ?? ""}
                      onChange={(e) =>
                        setClarifications((prev) => ({
                          ...prev,
                          [cand.candidateId]: e.target.value,
                        }))
                      }
                      className="input-base py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        clarifyMutation.mutate({
                          rxId: rx.id,
                          candidateId: cand.candidateId,
                          note: clarifications[cand.candidateId] ?? "",
                        })
                      }
                      disabled={!(clarifications[cand.candidateId] ?? "").trim()}
                      className="btn-secondary px-3 py-2 text-xs shrink-0"
                    >
                      Save Clarification
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Approved Items (only populated after Pharmacist Approval) */}
            {rx.reviewStatus === "APPROVED" && !rx.approvalInvalidated && rx.latestRevision.approvedItems.length > 0 && (
              <div className="space-y-3 rounded-button border border-primary/25 bg-primary/5 p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Pharmacist-Approved Items — Choose Quantities to Order
                </h4>
                {activeStores.length > 0 && (
                  <select
                    aria-label="Select partner pharmacy"
                    value={selectedStoreId || activeStores[0]._id}
                    onChange={(e) => setSelectedStoreId(e.target.value)}
                    className="input-base py-2 text-xs"
                  >
                    {activeStores.map((st) => (
                      <option key={st._id} value={st._id}>
                        {st.name} ({st.pinCode})
                      </option>
                    ))}
                  </select>
                )}
                {rx.latestRevision.approvedItems.map((item) => (
                  <div
                    key={item.medicineId}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-medium text-foreground">
                      {item.name} (Max approved: {item.approvedQuantity})
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={item.approvedQuantity}
                      value={pickedQty[item.medicineId] ?? item.approvedQuantity}
                      onChange={(e) =>
                        setPickedQty((prev) => ({
                          ...prev,
                          [item.medicineId]: Math.max(
                            0,
                            Math.min(item.approvedQuantity, Number(e.target.value) || 0),
                          ),
                        }))
                      }
                      className="input-base w-24 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => addApprovedMutation.mutate(rx)}
                  disabled={addApprovedMutation.isPending}
                  className="btn-primary text-xs touch-target"
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {addApprovedMutation.isPending ? "Validating stock & DDI…" : "Add Approved Items to Cart"}
                  </span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void openAuthorizedDownload(rx.id)}
                className="btn-ghost border border-border text-xs"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Authorized View</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setParentRxId(rx.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="btn-ghost border border-border text-xs"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Revised Image</span>
              </button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
