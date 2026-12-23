"use client";

import { useEffect, useState } from "react";
import { phaseSeconds, timerText } from "../client/phase-clock";
import styles from "./ui.module.css";

export function usePhaseSeconds(serverTime: string, endsAt: string | null) {
  const [tick, setTick] = useState<{ serverTime: string; endsAt: string | null; seconds: number | null }>();

  useEffect(() => {
    const started = performance.now();
    let timer: ReturnType<typeof setTimeout>;

    function update() {
      clearTimeout(timer);
      const elapsed = performance.now() - started;
      const seconds = phaseSeconds(serverTime, endsAt, elapsed);
      setTick({ serverTime, endsAt, seconds });
      if (seconds) {
        const remaining = Date.parse(endsAt!) - Date.parse(serverTime) - elapsed;
        timer = setTimeout(update, Math.max(1, remaining - (seconds - 1) * 1000));
      }
    }

    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [serverTime, endsAt]);

  return tick?.serverTime === serverTime && tick.endsAt === endsAt ? tick.seconds : phaseSeconds(serverTime, endsAt);
}

export function TimerValue({ seconds }: { seconds: number | null }) {
  return <span className={styles.timer} role="timer" aria-label={seconds === null
    ? "Vaxt məhdudiyyəti yoxdur" : `Qalan vaxt: ${seconds} saniyə`}>{timerText(seconds)}</span>;
}

export function Timer({ serverTime, endsAt }: { serverTime: string; endsAt: string | null }) {
  return <TimerValue seconds={usePhaseSeconds(serverTime, endsAt)} />;
}
