import { useEffect, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { Accessibility, CheckCircle2, Globe, Sparkles } from "lucide-react";
import { V3_LANGUAGE_LABELS, V3_LAUNCH_LANGUAGES, type V3LaunchLanguage } from "@amicure/shared";
import { v3Api } from "@/api/v3";
import { useAccessibilityStore } from "@/store/accessibility.store";

export function V3AccessibilitySettingsPage(): ReactElement {
  const { elderlyMode, largeText, highContrast, preferredLanguage, setPreferences } =
    useAccessibilityStore();

  useEffect(() => {
    void v3Api
      .getAccessibilityPrefs()
      .then((serverPrefs) => setPreferences(serverPrefs))
      .catch(() => null);
  }, [setPreferences]);

  const persistUpdate = (
    next: Partial<{
      elderlyMode: boolean;
      largeText: boolean;
      highContrast: boolean;
      preferredLanguage: V3LaunchLanguage;
    }>,
  ) => {
    const merged = {
      elderlyMode: next.elderlyMode ?? elderlyMode,
      largeText: next.largeText ?? largeText,
      highContrast: next.highContrast ?? highContrast,
      preferredLanguage: next.preferredLanguage ?? preferredLanguage,
    };
    setPreferences(merged);
    void v3Api.updateAccessibilityPrefs(merged).catch(() => null);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-6 animate-fade-in">
      <header className="space-y-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Accessibility className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Elderly Mode & Language Settings</span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          Accessibility & Display Preferences
        </h1>
        <p className="text-xs text-muted-foreground">
          Enable larger readable text, stronger contrast borders, and 52 px minimum touch buttons.
          Preferences stay strictly free of clinical or prescription data.
        </p>
      </header>

      <section className="card space-y-4 p-5">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2 className="font-heading text-base font-bold text-foreground">
              Persistent Elderly Mode
            </h2>
            <p className="text-xs text-muted-foreground">
              Scales text comfortably, increases button heights for easier tapping, boosts contrast,
              and highlights simplified navigation tasks. Voice is never required to complete any
              task.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={elderlyMode}
            onClick={() => persistUpdate({ elderlyMode: !elderlyMode })}
            className={elderlyMode ? "btn-primary shrink-0" : "btn-secondary shrink-0"}
          >
            {elderlyMode ? "Elderly Mode ON" : "Turn On"}
          </button>
        </div>

        <label className="flex items-center justify-between gap-3 py-1 text-sm text-foreground cursor-pointer">
          <span>Larger Readable Text (18 px base scale)</span>
          <input
            type="checkbox"
            checked={largeText || elderlyMode}
            disabled={elderlyMode}
            onChange={(e) => persistUpdate({ largeText: e.target.checked })}
            className="h-5 w-5 accent-primary"
          />
        </label>

        <label className="flex items-center justify-between gap-3 py-1 text-sm text-foreground cursor-pointer">
          <span>High-Contrast Borders & Captions</span>
          <input
            type="checkbox"
            checked={highContrast || elderlyMode}
            disabled={elderlyMode}
            onChange={(e) => persistUpdate({ highContrast: e.target.checked })}
            className="h-5 w-5 accent-primary"
          />
        </label>

        <div className="border-t border-border pt-4">
          <label
            htmlFor="pref-launch-lang"
            className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-foreground"
          >
            <Globe className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Preferred Launch Language (Medicine Strengths Unchanged)</span>
          </label>
          <select
            id="pref-launch-lang"
            value={preferredLanguage}
            onChange={(e) => persistUpdate({ preferredLanguage: e.target.value as V3LaunchLanguage })}
            className="input-base"
          >
            {V3_LAUNCH_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {V3_LANGUAGE_LABELS[lang]}
              </option>
            ))}
          </select>
        </div>
      </section>

      {elderlyMode && (
        <section className="card space-y-3 border-primary/40 p-5" aria-label="Task-focused quick actions">
          <div className="flex items-center gap-2 text-sm font-bold text-primary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Simplified Care Navigation</span>
          </div>
          <div className="grid gap-3">
            <Link to="/search" className="btn-primary justify-between">
              <span>Search & Order Medicines</span>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link to="/prescriptions" className="btn-secondary justify-between">
              <span>Upload Prescription Photo</span>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link to="/pharmacist-chat" className="btn-secondary justify-between">
              <span>Message a Pharmacist</span>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
