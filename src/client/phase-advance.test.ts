import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPhaseAdvance } from "./phase-advance";

const serverTime = "2026-04-01T20:00:00.000Z";
const firstPhase = { phaseId: "night", serverTime, endsAt: "2026-04-01T20:00:01.000Z", receivedAt: 0 };

describe("phase advancement", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses server time and the monotonic clock to send advance at the deadline", async () => {
    const request = vi.fn().mockResolvedValue(undefined);
    const settled = vi.fn();
    const phase = createPhaseAdvance({ request, settled });
    phase.setVisible(true);
    phase.update(firstPhase);

    await vi.advanceTimersByTimeAsync(999);
    expect(request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledOnce();
    expect(settled).toHaveBeenCalledWith({ phaseId: "night", error: undefined });
    phase.stop();
  });

  it("keeps one request in flight and retries only while the same phase is current", async () => {
    let finish!: () => void;
    const first = new Promise<void>((resolve) => { finish = resolve; });
    const request = vi.fn().mockReturnValueOnce(first).mockResolvedValue(undefined);
    const settled = vi.fn();
    const phase = createPhaseAdvance({ request, settled });
    phase.setVisible(true);
    phase.update(firstPhase);

    await vi.advanceTimersByTimeAsync(3000);
    expect(request).toHaveBeenCalledOnce();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(2);

    phase.update({
      phaseId: "morning", serverTime: "2026-04-01T20:00:03.000Z",
      endsAt: "2026-04-01T20:00:13.000Z", receivedAt: 3000,
    });
    await vi.advanceTimersByTimeAsync(2000);
    expect(request).toHaveBeenCalledTimes(2);
    phase.stop();
  });

  it("waits two seconds between failed attempts and pauses while hidden", async () => {
    const error = new Error("offline");
    const request = vi.fn().mockRejectedValue(error);
    const settled = vi.fn();
    const phase = createPhaseAdvance({ request, settled });
    phase.update(firstPhase);
    await vi.advanceTimersByTimeAsync(5000);
    expect(request).not.toHaveBeenCalled();

    phase.setVisible(true);
    expect(request).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toHaveBeenCalledWith({ phaseId: "night", error });
    expect(request).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledTimes(2);
    phase.stop();
  });

  it("drops completion from a phase that is no longer current", async () => {
    let finish!: () => void;
    const request = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const settled = vi.fn();
    const phase = createPhaseAdvance({ request, settled });
    phase.setVisible(true);
    phase.update(firstPhase);
    await vi.advanceTimersByTimeAsync(1000);

    phase.update(null);
    finish();
    await vi.advanceTimersByTimeAsync(5000);
    expect(settled).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledOnce();
    phase.stop();
  });
});
