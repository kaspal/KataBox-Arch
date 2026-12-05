// F3 (ADR 0029): the daily kata's clock. Wall time in the UI only (the simulation never sees
// it): started on the kata's page, it keeps running while you solve, shows as a chip in the
// shell, and its time is kept once the kata is done. It lives for the session (a restart of the
// app drops it).
import { useEffect, useState } from "react";
import { create } from "zustand";

type ClockState = { day: string | null; startedAt: number | null };

export const useDailyClock = create<ClockState>(() => ({ day: null, startedAt: null }));

/** Test seam: the wall clock. */
export const clockNow = { ms: () => Date.now() };

export const startClock = (day: string) => useDailyClock.setState({ day, startedAt: clockNow.ms() });
export const stopClock = () => useDailyClock.setState({ day: null, startedAt: null });

/** Whole seconds on the running clock (0 when stopped), updated every second. */
export function useClockSeconds(): number {
  const startedAt = useDailyClock((s) => s.startedAt);
  const read = () => (startedAt == null ? 0 : Math.max(0, Math.floor((clockNow.ms() - startedAt) / 1000)));
  const [s, setS] = useState(read);
  useEffect(() => {
    setS(read());
    if (startedAt == null) return;
    const id = window.setInterval(() => setS(read()), 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAt]);
  return s;
}

/** `m:ss`, or `h:mm:ss` past an hour. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}
