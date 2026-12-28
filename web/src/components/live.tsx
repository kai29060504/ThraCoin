"use client";

import { useTranslator } from "@/components/language";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Reloads the page's data now and then, unless the user is confirming something. */
export function AutoRefresh({ seconds = 12 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden && !document.querySelector("dialog[open]")) router.refresh();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}

/** A number that counts to its new value when it changes. */
export function Counter({ value, unit = "" }: { value: number; unit?: string }) {
  const t = useTranslator();
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, (now - start) / 700);
      current.current = Math.round(from + (value - from) * (1 - (1 - part) ** 3));
      setShown(current.current);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return t(`${shown}${unit}`);
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const t = useTranslator();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={t(label)}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="rounded-lg bg-white/15 px-3 py-1.5 text-sm font-medium transition hover:bg-white/25"
    >
      {t(copied ? "Copied" : "Copy")}
    </button>
  );
}
