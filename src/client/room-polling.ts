import type { ChatMessage, RoomView } from "../shared/types";
import { RoomApiError, roomErrorMessage } from "./api";

export const ROOM_POLL_MS = 2_000;
const IDLE_MS = 10 * 60_000;

export type RoomSnapshot = {
  room: RoomView | null;
  receivedAt: number;
  paused: boolean;
  offline: boolean;
  error: string | null;
  terminal: "unauthorized" | "missing" | null;
};

export const emptyRoomSnapshot: RoomSnapshot = {
  room: null, receivedAt: 0, paused: false, offline: false, error: null, terminal: null,
};

function mergeMessages(previous: ChatMessage[], next: ChatMessage[]) {
  const byId = new Map(previous.map((message) => [message.id, message]));
  for (const message of next) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

function changedChatScope(previous: RoomView, next: RoomView) {
  if (previous.game?.id !== next.game?.id || previous.meId !== next.meId) return true;
  const isDead = (room: RoomView) => room.players.some((player) => player.id === room.meId && player.status === "dead");
  return isDead(previous) !== isDead(next);
}

function idleScope(room: RoomView | null) {
  if (!room) return null;
  if (!room.game) return "lobby";
  return room.game.phase === "finished" ? room.game.id : null;
}

export function createRoomPolling({
  request, publish, now = () => performance.now(),
}: {
  request: (after: number, signal: AbortSignal) => Promise<RoomView>;
  publish: (snapshot: RoomSnapshot) => void;
  now?: () => number;
}) {
  let state = emptyRoomSnapshot;
  let visible = false;
  let disposed = false;
  let generation = 0;
  let active: AbortController | undefined;
  let queued = false;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let lastActivity = now();

  function update(changes: Partial<RoomSnapshot>) {
    state = { ...state, ...changes };
    publish(state);
  }

  function stopTimers() {
    clearTimeout(pollTimer);
    clearTimeout(idleTimer);
  }

  function invalidate() {
    generation++;
    active?.abort();
  }

  function terminate(error: RoomApiError) {
    stopTimers();
    invalidate();
    queued = false;
    update({ room: null, terminal: error.status === 401 ? "unauthorized" : "missing", error: error.message });
  }

  function running() {
    return !disposed && visible && !state.paused && !state.terminal;
  }

  function monitorIdle() {
    clearTimeout(idleTimer);
    if (!running() || !idleScope(state.room)) return;
    const left = IDLE_MS - (now() - lastActivity);
    if (left <= 0) {
      stopTimers();
      invalidate();
      queued = false;
      update({ paused: true });
    } else {
      idleTimer = setTimeout(monitorIdle, left);
    }
  }

  async function poll() {
    if (!running() || active) return;
    clearTimeout(pollTimer);
    const controller = new AbortController();
    active = controller;
    const ticket = generation;
    const started = now();
    queued = false;
    const previous = state.room;
    const after = previous?.messages.at(-1)?.id ?? 0;
    try {
      const response = await request(after, controller.signal);
      if (!running() || ticket !== generation) return;

      const changed = previous !== null && changedChatScope(previous, response);
      const messages = changed ? [] : mergeMessages(previous?.messages ?? [], response.messages);
      if (idleScope(previous) !== idleScope(response)) lastActivity = now();
      if (changed) {
        generation++;
        queued = true; // Request the full history for the new scope.
      }
      update({ room: { ...response, messages }, receivedAt: now(), offline: false, error: null });
      monitorIdle();
    } catch (error) {
      if (!running() || ticket !== generation) return;
      if (error instanceof RoomApiError && (error.status === 401 || error.status === 404)) terminate(error);
      else update({ offline: !(error instanceof RoomApiError), error: error instanceof RoomApiError ? roomErrorMessage(error) : null });
    } finally {
      active = undefined;
      if (running()) {
        if (queued) void poll();
        else pollTimer = setTimeout(() => void poll(), Math.max(0, ROOM_POLL_MS - (now() - started)));
      }
    }
  }

  function refresh(discardPending = false) {
    monitorIdle();
    if (!running()) return;
    if (discardPending) invalidate();
    queued = true;
    void poll();
  }

  return {
    refresh,
    setVisible(next: boolean) {
      if (visible === next) return;
      visible = next;
      if (next) refresh();
      else {
        stopTimers();
        invalidate();
        queued = false;
      }
    },
    activity() {
      if (state.paused) return;
      lastActivity = now();
      monitorIdle();
    },
    resume() {
      if (!state.paused || disposed) return;
      lastActivity = now();
      update({ paused: false });
      refresh();
    },
    disconnected() {
      if (!disposed && !state.terminal) update({ offline: true });
    },
    failSession(error: RoomApiError) {
      if (!disposed && !state.terminal) terminate(error);
    },
    stop() {
      disposed = true;
      stopTimers();
      invalidate();
    },
  };
}
