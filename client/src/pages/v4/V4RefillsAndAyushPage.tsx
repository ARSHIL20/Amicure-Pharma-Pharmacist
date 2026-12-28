import { useState, type FormEvent, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Leaf, Mic, ShieldAlert, ShoppingCart, XCircle } from "lucide-react";
import { v4Api, type V4RefillDraftDto } from "@/api/v4";
import { getNearbyPharmacies } from "@/api/pharmacies";
import { useCartStore } from "@/store/cart.store";

export function V4RefillsAndAyushPage(): ReactElement {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { clearCart, setPharmacy, addItem } = useCartStore();

  const [sourceChannel, setSourceChannel] = useState<
    "ALEXA_LINKED" | "GOOGLE_ASSISTANT_LINKED" | "VOICE_INTENT"
  >("ALEXA_LINKED");
  const [spokenText, setSpokenText] = useState("");
  const [selectedMatchByDraft, setSelectedMatchByDraft] = useState<Record<string, string>>({});
  const [qtyByDraft, setQtyByDraft] = useState<Record<string, number>>({});
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [reauthenticatedByDraft, setReauthenticatedByDraft] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: drafts = [], error: draftsError } = useQuery({
    queryKey: ["v4", "refill-drafts"],
    queryFn: () => v4Api.listRefillDrafts(),
    retry: 0,
  });

  const { data: ayushItems = [], error: ayushError } = useQuery({
    queryKey: ["v4", "ayush"],
    queryFn: () => v4Api.listAyush(),
    retry: 0,
  });

  const { data: pharmaciesData } = useQuery({
    queryKey: ["v4", "pharmacies-for-refill"],
    queryFn: () => getNearbyPharmacies({ lat: 25.4358, lng: 81.8463, radius: 25 }),
    retry: 0,
  });
  const activeStores = pharmaciesData?.data ?? [];

  const createDraftMutation = useMutation({
    mutationFn: () => v4Api.createRefillDraft({ sourceChannel, spokenText: spokenText.trim() }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setNotice(
        res.status === "AMBIGUOUS_REQUIRES_SELECTION"
          ? "Multiple medicines matched your spoken request. Select the exact medicine & strength before confirming."
          : res.status === "BLOCKED"
            ? "No active catalog medicine matched cleanly. Refine name or use Medicine Search."
            : "Draft refill created safely. Confirm exact medicine & reauthenticate before checkout.",
      );
      setSpokenText("");
      void queryClient.invalidateQueries({ queryKey: ["v4", "refill-drafts"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async (draft: V4RefillDraftDto) => {
      const storeId = selectedStoreId || activeStores[0]?._id || "";
      const storeObj = activeStores.find((s) => s._id === storeId);
      const selectedMedicineId =
        selectedMatchByDraft[draft.id] || draft.ambiguousMatches[0]?.medicineId || "";
      const quantity = qtyByDraft[draft.id] || 1;
      const reauthenticated = Boolean(reauthenticatedByDraft[draft.id]);

      if (!storeId || !selectedMedicineId) {
        throw new Error("Select both a store and an exact medicine candidate.");
      }
      if (!reauthenticated) {
        throw new Error("Tick the reauthentication confirmation box before sending to checkout.");
      }

      const res = await v4Api.confirmRefillDraft(draft.id, {
        expectedRevision: draft.revision,
        reauthenticated: true,
        selectedMedicineId,
        quantity,
        storeId,
      });

      return { res, storeId, storeName: storeObj?.name ?? "Selected Pharmacy" };
    },
    onSuccess: ({ res, storeId, storeName }) => {
      setErrorMsg(null);
      const line = res.cart.lines[0];
      if (!res.cart.orderable || !line) {
        setErrorMsg("Selected pharmacy lacks active stock for this item right now. Pick another pharmacy.");
        void queryClient.invalidateQueries({ queryKey: ["v4", "refill-drafts"] });
        return;
      }
      clearCart();
      setPharmacy({ id: storeId, name: storeName });
      addItem(
        {
          medicineId: line.medicineId,
          name: line.name,
          packSize: line.packSize,
          price: Math.round(line.sellingPaise / 100),
          mrp: line.mrpPaise ? Math.round(line.mrpPaise / 100) : undefined,
          quantity: line.quantity,
          rxRequired: line.rxRequired,
          ddiCovered: line.ddiCovered,
        },
        { id: storeId, name: storeName },
      );
      void queryClient.invalidateQueries({ queryKey: ["v4", "refill-drafts"] });
      navigate("/cart");
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    createDraftMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <header className="space-y-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Voice Refill Drafts &amp; Reviewed AYUSH Pilot</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Voice Refill Drafts &amp; Approved AYUSH Catalog
        </h1>
        <p className="text-xs text-foreground/80">
          Voice assistants NEVER submit or charge orders automatically. Every refill stays a draft requiring exact strength selection, reauthentication, and full cart/DDI/prescription checks.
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

      {/* Voice Refill Draft Section */}
      {draftsError ? (
        <div className="card p-5 text-sm text-foreground/80">{(draftsError as Error).message}</div>
      ) : (
        <section className="card p-5 space-y-4">
          <h2 className="font-heading text-base font-bold text-foreground">
            Create Draft Refill Request (Safe Disambiguation)
          </h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                aria-label="Voice source channel"
                value={sourceChannel}
                onChange={(e) =>
                  setSourceChannel(
                    e.target.value as "ALEXA_LINKED" | "GOOGLE_ASSISTANT_LINKED" | "VOICE_INTENT",
                  )
                }
                className="input-base"
              >
                <option value="ALEXA_LINKED">Alexa Linked Account</option>
                <option value="GOOGLE_ASSISTANT_LINKED">Google Assistant Linked</option>
                <option value="VOICE_INTENT">Direct Voice Note</option>
              </select>
              <input
                type="text"
                value={spokenText}
                onChange={(e) => setSpokenText(e.target.value)}
                placeholder="e.g., Paracetamol"
                className="input-base sm:col-span-2"
                required
              />
            </div>
            <button type="submit" disabled={createDraftMutation.isPending} className="btn-primary min-h-[44px]">
              Create Draft (Never Auto-Orders)
            </button>
          </form>

          {activeStores.length > 0 && (
            <div>
              <label htmlFor="refill-store" className="block text-xs font-medium text-foreground/80 mb-1">
                Dispensing Pharmacy for Cart Confirmation
              </label>
              <select
                id="refill-store"
                value={selectedStoreId || activeStores[0]._id}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="input-base w-full"
              >
                {activeStores.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.pinCode || "211001"})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-3">
            {drafts.map((d) => (
              <article key={d.id} className="rounded-xl border border-border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-foreground">
                    “{d.spokenText}” — <span className="text-primary">{d.status}</span>
                  </p>
                  <span className="text-xs text-foreground/80">{d.sourceChannel}</span>
                </div>

                {d.status !== "CONFIRMED" && d.ambiguousMatches.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-foreground">
                      Select Exact Medicine &amp; Strength:
                    </p>
                    <div className="space-y-1.5">
                      {d.ambiguousMatches.map((m) => (
                        <label key={m.medicineId} className="flex items-center gap-2 text-xs cursor-pointer min-h-[44px]">
                          <input
                            type="radio"
                            name={`match-${d.id}`}
                            checked={(selectedMatchByDraft[d.id] || d.ambiguousMatches[0]?.medicineId) === m.medicineId}
                            onChange={() =>
                              setSelectedMatchByDraft((prev) => ({ ...prev, [d.id]: m.medicineId }))
                            }
                            className="h-4 w-4 accent-primary"
                          />
                          <span>
                            {m.name} {m.packSize ? `(${m.packSize})` : ""}{" "}
                            {m.rxRequired ? "— Rx Verification Required" : ""}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="text-xs flex items-center gap-2">
                        <span>Qty:</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={qtyByDraft[d.id] ?? 1}
                          onChange={(e) =>
                            setQtyByDraft((prev) => ({ ...prev, [d.id]: Number(e.target.value) }))
                          }
                          className="input-base w-20 py-1"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-xs cursor-pointer min-h-[44px]">
                        <input
                          type="checkbox"
                          checked={Boolean(reauthenticatedByDraft[d.id])}
                          onChange={(e) =>
                            setReauthenticatedByDraft((prev) => ({
                              ...prev,
                              [d.id]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-primary"
                        />
                        <span>Confirm my session identity &amp; move selection to cart</span>
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => confirmMutation.mutate(d)}
                      disabled={confirmMutation.isPending}
                      className="btn-secondary min-h-[44px] text-xs inline-flex items-center gap-1"
                    >
                      <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                      <span>Verify Stock/Rx &amp; Add to Cart</span>
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Reviewed AYUSH Catalog Section */}
      <section className="card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Leaf className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="font-heading text-base font-bold text-foreground">
            Approved AYUSH Pilot SKUs
          </h2>
        </div>
        <div className="rounded-xl border border-warning bg-surface p-3 text-xs text-foreground flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Only clinically reviewed &amp; approved SKUs appear here. Suspended products are filtered server-side and AYUSH formulations must never delay emergency or prescription therapy.
          </span>
        </div>
        {ayushError ? (
          <p className="text-sm text-foreground/80">{(ayushError as Error).message}</p>
        ) : ayushItems.length === 0 ? (
          <p className="text-sm text-foreground/80">No approved AYUSH items available.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ayushItems.map((item) => (
              <div key={item.code} className="rounded-xl border border-border p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-primary">{item.code}</span>
                  <span className="text-sm font-bold tabular-nums">₹{(item.pricePaise / 100).toFixed(0)}</span>
                </div>
                <p className="text-sm font-semibold text-foreground">{item.name}</p>
                <p className="text-xs text-foreground/80">
                  {item.packSize} — {item.classicalReference}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
