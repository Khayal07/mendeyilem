export function phaseRemainingMs(serverTime: string, endsAt: string | null, elapsedMs = 0) {
  if (!endsAt) return null;
  const remaining = Date.parse(endsAt) - Date.parse(serverTime) - elapsedMs;
  return Number.isFinite(remaining) ? Math.max(0, remaining) : null;
}

export function phaseSeconds(serverTime: string, endsAt: string | null, elapsedMs = 0) {
  const remaining = phaseRemainingMs(serverTime, endsAt, elapsedMs);
  return remaining === null ? null : Math.ceil(remaining / 1000);
}

export function timerText(seconds: number | null) {
  if (seconds === null) return "—";
  return [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, "0")).join(":");
}
