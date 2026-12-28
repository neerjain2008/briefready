"use client";

import { useState } from "react";

interface CopyButtonProps {
  label: string;
  getText: () => string;
  variant?: "primary" | "secondary";
  className?: string;
}

export function CopyButton({
  label,
  getText,
  variant = "secondary",
  className = "",
}: CopyButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");

  async function handleCopy() {
    const text = getText();
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.top = "-9999px";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(helper);
        if (!ok) {
          throw new Error("Copy command rejected");
        }
      }
      setState("copied");
      window.setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("error");
      window.setTimeout(() => setState("idle"), 3000);
    }
  }

  const base =
    "inline-flex items-center justify-center gap-1.5 border px-3.5 py-2 font-mono text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50";
  const styles =
    variant === "primary"
      ? "border-vermilion bg-vermilion text-white hover:bg-[#c83514]"
      : "border-ink bg-surface text-ink hover:bg-paper-alt";

  const displayLabel =
    state === "copied" ? "Copied ✓" : state === "error" ? "Copy failed" : label;

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`${base} ${styles} ${className}`}
      aria-live="polite"
    >
      {displayLabel}
    </button>
  );
}
