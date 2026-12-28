/**
 * V3 Accessibility & Elderly-Mode Preference Store (Non-Clinical Only)
 *
 * Stores ONLY UI display preferences (`elderlyMode`, `largeText`, `highContrast`,
 * `preferredLanguage`). Deliberately keeps preference storage free of clinical data,
 * prescriptions, or patient identifiers.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { V3LaunchLanguage } from "@amicure/shared";

interface AccessibilityState {
  elderlyMode: boolean;
  largeText: boolean;
  highContrast: boolean;
  preferredLanguage: V3LaunchLanguage;
  setPreferences: (partial: Partial<Omit<AccessibilityState, "setPreferences" | "resetPreferences">>) => void;
  resetPreferences: () => void;
}

function applyAccessibilityClasses(state: {
  elderlyMode: boolean;
  largeText: boolean;
  highContrast: boolean;
}) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("elderly-mode", state.elderlyMode);
  root.classList.toggle("large-text", state.largeText || state.elderlyMode);
  root.classList.toggle("high-contrast", state.highContrast || state.elderlyMode);
}

export const useAccessibilityStore = create<AccessibilityState>()(
  persist(
    (set, get) => ({
      elderlyMode: false,
      largeText: false,
      highContrast: false,
      preferredLanguage: "en",

      setPreferences: (partial) => {
        const next = {
          elderlyMode: partial.elderlyMode ?? get().elderlyMode,
          largeText: partial.largeText ?? get().largeText,
          highContrast: partial.highContrast ?? get().highContrast,
          preferredLanguage: partial.preferredLanguage ?? get().preferredLanguage,
        };
        applyAccessibilityClasses(next);
        set(next);
      },

      resetPreferences: () => {
        const defaults = {
          elderlyMode: false,
          largeText: false,
          highContrast: false,
          preferredLanguage: "en" as V3LaunchLanguage,
        };
        applyAccessibilityClasses(defaults);
        set(defaults);
      },
    }),
    { name: "amicure_accessibility_prefs" },
  ),
);

export function initAccessibility(): void {
  const { elderlyMode, largeText, highContrast } = useAccessibilityStore.getState();
  applyAccessibilityClasses({ elderlyMode, largeText, highContrast });
}
