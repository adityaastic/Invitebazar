"use client";

import React, { useEffect, useState } from "react";

function getSaleName(date: Date): string {
  const ist = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const m = ist.getMonth() + 1;
  const d = ist.getDate();

  if (m === 1 && d === 1) return "New Year Sale";
  if (m === 1 && d >= 13 && d <= 15) return "Makar Sankranti Sale";
  if (m === 1 && d === 26) return "Republic Day Sale";
  if (m === 2 && d === 14) return "Valentine's Day Sale";
  if (m === 3 && d === 8) return "Women's Day Sale";
  if (m === 8 && d === 15) return "Independence Day Sale";
  if (m === 12 && d === 25) return "Christmas Sale";
  return "Limited Time Offer";
}

function getRemainingSeconds(date: Date): number {
  const istNow = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const endOfDay = new Date(istNow);
  endOfDay.setHours(23, 59, 59, 999);
  return Math.max(0, Math.floor((endOfDay.getTime() - istNow.getTime()) / 1000));
}

function formatCountdown(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

export default function PromoBanner() {
  const [saleName, setSaleName] = useState<string>("");
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setSaleName(getSaleName(now));
      setRemaining(getRemainingSeconds(now));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div
      className="w-full text-center py-2 text-xs sm:text-sm tracking-wide border-b flex items-center justify-center gap-2 sm:gap-3"
      style={{
        background: "linear-gradient(135deg, var(--brand-start), var(--brand-end))",
        borderColor: "rgba(0, 0, 0, 0.1)",
        fontFamily: "var(--font-body)",
      }}
    >
      <span style={{ color: "#ffffff" }}>
        <span className="font-semibold" style={{ color: "#ffffff" }}>
          50% off
        </span>
        {saleName ? (
          <>
            <span className="mx-1.5" style={{ color: "rgba(255,255,255,0.85)" }}>•</span>
            <span className="font-semibold">{saleName}</span>
          </>
        ) : null}
      </span>
      <span style={{ color: "rgba(255,255,255,0.85)" }}> • </span>
      <span style={{ color: "#ffffff" }}>Ends in </span>
      <span className="font-semibold tabular-nums" style={{ color: "#ffffff" }}>
        {remaining === null ? "--h --m --s" : formatCountdown(remaining)}
      </span>
    </div>
  );
}
