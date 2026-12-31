"use client";

import { ArrowDownToLine, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const dismissKey = "schoolos-android-prompt-dismissed-until";
const releaseUrl = "https://github.com/nestonestokoko-glitch/SchoolOS/releases/latest/download/SchoolOS-Android.apk";

export function AndroidInstallPrompt() {
  const [open, setOpen] = useState(false);

  const dismiss = useCallback(() => {
    try {
      window.localStorage.setItem(dismissKey, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    } catch {
      // The dialog can still close for this visit without browser storage.
    }
    setOpen(false);
  }, []);

  useEffect(() => {
    const isAndroid = /Android/i.test(navigator.userAgent);
    const isInstalled = window.matchMedia("(display-mode: standalone)").matches;
    const isLocalApp = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    if (!isAndroid || isInstalled || isLocalApp) return;

    try {
      const dismissedUntil = Number(window.localStorage.getItem(dismissKey) || 0);
      if (dismissedUntil > Date.now()) return;
    } catch {
      // Keep the install offer available when browser storage is disabled.
    }

    const timer = window.setTimeout(() => setOpen(true), 4200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dismiss, open]);

  if (!open) return null;

  return (
    <div className="android-install-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) dismiss(); }}>
      <section className="android-install-dialog" role="dialog" aria-modal="true" aria-labelledby="android-install-title" aria-describedby="android-install-copy">
        <button className="android-install-close" onClick={dismiss} aria-label="Close Android app offer" type="button"><X size={19} /></button>
        <div className="android-install-brand">
          <img src="/schoolos-logo.png" alt="" width="60" height="60" />
          <span><i /> SchoolOS for Android</span>
        </div>
        <p className="android-install-kicker">Your school, ready to go</p>
        <h2 id="android-install-title">Take SchoolOS with you.</h2>
        <p id="android-install-copy">Run your school workspace on Android, even without internet. Its records stay on this device and do not sync with the web app.</p>
        <a className="android-install-download" href={releaseUrl}>
          Download the Android APK <ArrowDownToLine size={18} />
        </a>
        <button className="android-install-later" type="button" onClick={dismiss}>Maybe later</button>
        <p className="android-install-note">For Android phones and tablets · Version 1.13.1</p>
      </section>
    </div>
  );
}
