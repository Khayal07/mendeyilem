"use client";

import { useEffect } from "react";

// Telefonun ekranı sönəndə sorğular dayanır və oyunçu oflayn olur. Brauzer dəstəkləmirsə və ya
// icazə vermirsə (məsələn, batareya azdır), oyun əvvəlki kimi davam edir.
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let requesting = false;
    let stopped = false;

    async function keepAwake() {
      if (document.hidden || requesting || (lock && !lock.released)) return;
      requesting = true;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (stopped) await lock.release();
      } catch {
        // Növbəti toxunuşda yenidən cəhd olunur.
      } finally {
        requesting = false;
      }
    }

    void keepAwake();
    // Səhifədən çıxanda brauzer kilidi özü buraxır. Bəzi brauzerlər onu yalnız toxunuşdan sonra verir.
    document.addEventListener("visibilitychange", keepAwake);
    document.addEventListener("pointerdown", keepAwake);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", keepAwake);
      document.removeEventListener("pointerdown", keepAwake);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
