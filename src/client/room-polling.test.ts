import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { RoomView } from "../shared/types";
import { RoomApiError } from "./api";
import { makeDemoRoom } from "./fixtures/rooms";
import { makeVotingRoom } from "./fixtures/day";
import { createRoomPolling, ROOM_POLL_MS, type RoomSnapshot } from "./room-polling";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function setup() {
  const pending: Array<{ resolve: (room: RoomView) => void; reject: (error: Error) => void }> = [];
  const request = vi.fn((_after: number, _signal: AbortSignal) => new Promise<RoomView>((resolve, reject) => pending.push({ resolve, reject })));
  const publish = vi.fn<(snapshot: RoomSnapshot) => void>();
  const sync = createRoomPolling({ request, publish, now: Date.now });
  const snapshot = () => publish.mock.lastCall?.[0];
  const resolve = async (room: RoomView) => {
    pending.shift()!.resolve(room);
    await vi.advanceTimersByTimeAsync(0);
  };
  const reject = async (error: Error) => {
    pending.shift()!.reject(error);
    await vi.advanceTimersByTimeAsync(0);
  };
  return { request, sync, snapshot, resolve, reject };
}

it("eyni anda bir state sorğusu saxlayır və mesajları id üzrə təkrarsız yığır", async () => {
  const { request, sync, resolve, snapshot } = setup();
  const lobby = makeDemoRoom();
  sync.setVisible(true);
  sync.refresh();
  expect(request).toHaveBeenCalledTimes(1);

  await resolve(lobby);
  expect(request.mock.calls.map(([after]) => after)).toEqual([0, 3]);
  const extra = { ...lobby.messages[0], id: 4 };
  await resolve({ ...lobby, messages: [lobby.messages[2], extra] });
  expect(snapshot()?.room?.messages.map(({ id }) => id)).toEqual([1, 2, 3, 4]);
  await vi.advanceTimersByTimeAsync(ROOM_POLL_MS);
  expect(request.mock.lastCall?.[0]).toBe(4);
  sync.stop();
});

it("hərəkətdən əvvəl başlayan cavabı atır və oyun dəyişəndə after=0 ilə yeni tarixçə alır", async () => {
  const { request, sync, resolve, snapshot } = setup();
  const lobby = makeDemoRoom();
  sync.setVisible(true);
  await resolve(lobby);
  await vi.advanceTimersByTimeAsync(ROOM_POLL_MS);

  sync.refresh(true);
  expect(request.mock.lastCall?.[1].aborted).toBe(true);
  expect(request).toHaveBeenCalledTimes(2);
  const stale = { ...lobby.messages[0], id: 99 };
  await resolve({ ...lobby, messages: [stale] });
  expect(snapshot()?.room?.messages.map(({ id }) => id)).toEqual([1, 2, 3]);

  const game = makeVotingRoom();
  await resolve(game);
  expect(snapshot()?.room?.game?.id).toBe(game.game.id);
  expect(snapshot()?.room?.messages).toEqual([]);
  expect(request.mock.calls.map(([after]) => after)).toEqual([0, 3, 3, 0]);
  await resolve(game);
  expect(snapshot()?.room?.messages).toEqual(game.messages);
  sync.stop();
});

it("oyunçu öləndə tarixi sıfırlayır, gizli tabda dayanır və qayıdanda dərhal soruşur", async () => {
  const { request, sync, resolve, snapshot } = setup();
  const alive = makeVotingRoom();
  const dead = makeVotingRoom("dead");
  sync.setVisible(true);
  await resolve(alive);
  await vi.advanceTimersByTimeAsync(ROOM_POLL_MS);
  await resolve(dead);
  expect(snapshot()?.room?.messages).toEqual([]);
  expect(request.mock.lastCall?.[0]).toBe(0);
  await resolve(dead);

  const calls = request.mock.calls.length;
  sync.setVisible(false);
  await vi.advanceTimersByTimeAsync(5 * ROOM_POLL_MS);
  expect(request).toHaveBeenCalledTimes(calls);
  sync.setVisible(true);
  expect(request).toHaveBeenCalledTimes(calls + 1);
  sync.stop();
});

it("şəbəkə kəsiləndə son otağı saxlayır, bərpadan sonra 401-i sessiya xətası kimi bildirir", async () => {
  const { sync, resolve, reject, snapshot } = setup();
  const lobby = makeDemoRoom();
  sync.setVisible(true);
  await resolve(lobby);
  await vi.advanceTimersByTimeAsync(ROOM_POLL_MS);
  await reject(new TypeError("Offline"));
  expect(snapshot()).toMatchObject({ offline: true, room: lobby });
  sync.refresh(true);
  await resolve(lobby);
  expect(snapshot()?.offline).toBe(false);

  sync.refresh(true);
  await reject(new RoomApiError(401, "UNAUTHORIZED", "Yenidən daxil ol."));
  expect(snapshot()).toMatchObject({ terminal: "unauthorized", room: null, error: "Yenidən daxil ol." });
  sync.stop();
});

it.each(["lobby", "finished", "voting"] as const)("%s mərhələsində fasilə qaydasına əməl edir", async (phase) => {
  const { request, sync, resolve, snapshot } = setup();
  const voting = makeVotingRoom();
  const room = phase === "lobby" ? makeDemoRoom() : { ...voting, game: { ...voting.game, phase } };
  sync.setVisible(true);
  await resolve(room);
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(snapshot()?.paused).toBe(phase !== "voting");
  if (phase !== "voting") {
    const calls = request.mock.calls.length;
    // An aborted request settles before the replacement starts.
    sync.resume();
    await resolve(room);
    expect(request).toHaveBeenCalledTimes(calls + 1);
    expect(snapshot()?.paused).toBe(false);
  }
  sync.stop();
});
