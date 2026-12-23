import { phaseRemainingMs } from "./phase-clock";
import { ROOM_POLL_MS } from "./room-polling";

type PhaseDeadline = {
  phaseId: string;
  endsAt: string;
  serverTime: string;
  receivedAt: number;
};

export function createPhaseAdvance({ request, settled, now = () => performance.now() }: {
  request: () => Promise<unknown>;
  settled: (result: { phaseId: string; error?: unknown }) => void;
  now?: () => number;
}) {
  let deadline: PhaseDeadline | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastAttempt: { phaseId: string; at: number } | undefined;
  let visible = false;
  let inFlight = false;
  let stopped = false;

  function schedule() {
    clearTimeout(timer);
    if (stopped || !visible || inFlight || !deadline) return;

    const time = now();
    const remaining = phaseRemainingMs(deadline.serverTime, deadline.endsAt, time - deadline.receivedAt);
    if (remaining === null) return;

    const retry = lastAttempt?.phaseId === deadline.phaseId ? lastAttempt.at + ROOM_POLL_MS - time : 0;
    const wait = Math.max(remaining, retry);
    if (wait > 0) {
      timer = setTimeout(schedule, wait);
    } else {
      void advance(deadline.phaseId, time);
    }
  }

  async function advance(phaseId: string, at: number) {
    inFlight = true;
    lastAttempt = { phaseId, at };
    let failure: unknown;
    try {
      await request();
    } catch (error) {
      failure = error;
    } finally {
      if (!stopped && deadline?.phaseId === phaseId) settled({ phaseId, error: failure });
      inFlight = false;
      schedule();
    }
  }

  return {
    update(next: PhaseDeadline | null) {
      deadline = next;
      schedule();
    },
    setVisible(next: boolean) {
      visible = next;
      schedule();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
