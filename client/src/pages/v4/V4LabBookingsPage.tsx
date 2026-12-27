import { useState, type FormEvent, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileDown, FlaskConical, FolderPlus, XCircle } from "lucide-react";
import { makeV4IdempotencyKey, v4Api, type V4LabTestCatalogDto } from "@/api/v4";

export function V4LabBookingsPage(): ReactElement {
  const queryClient = useQueryClient();

  const [selectedTest, setSelectedTest] = useState<V4LabTestCatalogDto | null>(null);
  const [slotWindow, setSlotWindow] = useState("Tomorrow 07:00-09:00 IST");
  const [zonePinCode, setZonePinCode] = useState("211001");
  const [collectionAddress, setCollectionAddress] = useState("");
  const [draftKey, setDraftKey] = useState(() => makeV4IdempotencyKey("lab"));

  const [viewedReport, setViewedReport] = useState<{ bookingId: string; content: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: tests = [], isLoading: loadingTests, error: testsError } = useQuery({
    queryKey: ["v4", "lab-tests"],
    queryFn: () => v4Api.listLabTests(),
    retry: 0,
  });

  const { data: bookings = [] } = useQuery({
    queryKey: ["v4", "lab-bookings"],
    queryFn: () => v4Api.listLabBookings(),
    retry: 0,
  });

  const bookMutation = useMutation({
    mutationFn: () => {
      if (!selectedTest) throw new Error("Select a diagnostic test first.");
      return v4Api.createLabBooking(
        {
          testCode: selectedTest.testCode,
          slotWindow: slotWindow.trim(),
          zonePinCode: zonePinCode.trim(),
          collectionAddress: collectionAddress.trim(),
        },
        draftKey,
      );
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setNotice(
        res.replayed
          ? "Existing home sample collection booking recovered safely."
          : `Home lab collection booked (${res.booking.testName}). Preparation instructions saved with booking.`,
      );
      setDraftKey(makeV4IdempotencyKey("lab"));
      void queryClient.invalidateQueries({ queryKey: ["v4", "lab-bookings"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (b: { id: string; revision: number }) => v4Api.cancelLabBooking(b.id, b.revision),
    onSuccess: () => {
      setErrorMsg(null);
      setNotice("Lab booking cancelled.");
      void queryClient.invalidateQueries({ queryKey: ["v4", "lab-bookings"] });
    },
    onError: (err: Error) => {
      setNotice(null);
      setErrorMsg(err.message);
    },
  });

  const viewReportMutation = useMutation({
    mutationFn: async (bookingId: string) => {
      const link = await v4Api.getLabReportLink(bookingId);
      const content = await v4Api.fetchAuthorizedLabReportText(link.downloadPath);
      return { bookingId, content };
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setViewedReport(res);
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const saveHistoryMutation = useMutation({
    mutationFn: (bookingId: string) => v4Api.saveLabReportToHistory(bookingId),
    onSuccess: () => {
      setErrorMsg(null);
      setNotice("Authorized lab report explicitly saved to your Health Records dashboard.");
      void queryClient.invalidateQueries({ queryKey: ["v4", "lab-bookings"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const handleBook = (e: FormEvent) => {
    e.preventDefault();
    bookMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <header className="space-y-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
          <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Home Diagnostic Lab Pilot</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Home Lab Sample Collection &amp; Reports
        </h1>
        <p className="text-xs text-foreground/80">
          Reports stay private under signed short-lived links (never cached in offline storage). Save explicitly to Health Records when ready.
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

      {testsError ? (
        <div className="card p-5 text-sm text-foreground/80">{(testsError as Error).message}</div>
      ) : (
        <form onSubmit={handleBook} className="card p-5 space-y-4">
          <h2 className="font-heading text-base font-bold text-foreground">1. Choose NABL Partner Test</h2>
          {loadingTests ? (
            <p className="text-sm text-foreground/80">Loading test catalog...</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {tests.map((test) => {
                const chosen = selectedTest?.testCode === test.testCode;
                return (
                  <button
                    key={test.testCode}
                    type="button"
                    onClick={() => setSelectedTest(test)}
                    className={`rounded-xl border p-4 text-left space-y-1 transition min-h-[44px] ${
                      chosen ? "border-primary bg-primary/10" : "border-border bg-surface hover:border-primary/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-primary">{test.testCode}</span>
                      <span className="text-sm font-bold tabular-nums">₹{(test.pricePaise / 100).toFixed(0)}</span>
                    </div>
                    <p className="text-sm font-semibold text-foreground">{test.testName}</p>
                    <p className="text-xs text-foreground/80">{test.preparationInstructions}</p>
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="lab-slot" className="block text-xs font-medium text-foreground/80 mb-1">
                Collection Time Window
              </label>
              <select
                id="lab-slot"
                value={slotWindow}
                onChange={(e) => setSlotWindow(e.target.value)}
                className="input-base w-full"
              >
                <option value="Tomorrow 07:00-09:00 IST">Tomorrow 07:00-09:00 IST (Morning Fasting)</option>
                <option value="Tomorrow 10:00-12:00 IST">Tomorrow 10:00-12:00 IST</option>
                <option value="Today 17:00-19:00 IST">Today 17:00-19:00 IST</option>
              </select>
            </div>
            <div>
              <label htmlFor="lab-pin" className="block text-xs font-medium text-foreground/80 mb-1">
                Zone PIN Code (211001–211002)
              </label>
              <input
                id="lab-pin"
                type="text"
                maxLength={6}
                value={zonePinCode}
                onChange={(e) => setZonePinCode(e.target.value)}
                className="input-base w-full"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="lab-addr" className="block text-xs font-medium text-foreground/80 mb-1">
              Home Sample Collection Address
            </label>
            <input
              id="lab-addr"
              type="text"
              value={collectionAddress}
              onChange={(e) => setCollectionAddress(e.target.value)}
              placeholder="House no., street, Prayagraj"
              className="input-base w-full"
              required
            />
          </div>

          <button type="submit" disabled={!selectedTest || bookMutation.isPending} className="btn-primary w-full min-h-[48px]">
            {bookMutation.isPending ? "Booking Home Collection..." : "Book Home Sample Collection"}
          </button>
        </form>
      )}

      {viewedReport && (
        <section className="card p-5 space-y-2 border-primary bg-surface">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-sm font-bold text-foreground">Authorized Lab Report Preview (No Offline Cache)</h2>
            <button type="button" onClick={() => setViewedReport(null)} className="btn-ghost text-xs">
              Close Preview
            </button>
          </div>
          <pre className="whitespace-pre-wrap rounded-xl border border-border bg-surface p-3 text-xs text-foreground overflow-x-auto">
            {viewedReport.content}
          </pre>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-heading text-base font-bold text-foreground">Your Lab Bookings</h2>
        {bookings.length === 0 ? (
          <div className="card p-4 text-sm text-foreground/80">No home lab bookings yet.</div>
        ) : (
          bookings.map((b) => (
            <article key={b.id} className="card p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-foreground">
                    {b.testName} — <span className="text-primary">{b.status}</span>
                  </p>
                  <p className="text-xs text-foreground/80">
                    {b.slotWindow} | {b.collectionAddress} | {b.partnerName}
                  </p>
                </div>
                <span className="text-sm font-bold tabular-nums">₹{(b.pricePaise / 100).toFixed(0)}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {b.status === "REPORT_READY" && (
                  <>
                    <button
                      type="button"
                      onClick={() => viewReportMutation.mutate(b.id)}
                      className="btn-secondary min-h-[44px] text-xs inline-flex items-center gap-1"
                    >
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download / View Report</span>
                    </button>
                    {b.savedToHealthRecordId ? (
                      <Link to="/health-records" className="btn-ghost text-xs text-primary min-h-[44px]">
                        Saved in Health Records
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => saveHistoryMutation.mutate(b.id)}
                        className="btn-primary min-h-[44px] text-xs inline-flex items-center gap-1"
                      >
                        <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Save to Health History</span>
                      </button>
                    )}
                  </>
                )}
                {!["REPORT_READY", "CANCELLED"].includes(b.status) && (
                  <button
                    type="button"
                    onClick={() => cancelMutation.mutate({ id: b.id, revision: b.revision })}
                    className="btn-ghost text-xs text-danger min-h-[44px]"
                  >
                    Cancel Booking
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
