import { availableActions } from "../engine/availableActions";
import { isAllowed } from "../engine/choices";
import { createGame, SettingsError } from "../engine/createGame";
import { phaseSeconds } from "../engine/phases";
import type { Action, GameState } from "../engine/types";
import type { ActionRequest, OkResponse } from "../shared/api";
import type { RoomSettings } from "../shared/types";
import { isOnline } from "./buildRoomView";
import * as db from "./db";
import { ApiError } from "./http";
import { OK, readRoom, requireHost, ROOM_ATTEMPTS, withRetry } from "./member";
import { advanceAfterWrite, advanceIfDue, rng } from "./transition";

export async function startGame(request: Request, code: string): Promise<OkResponse> {
  return withRetry(ROOM_ATTEMPTS, async () => {
    const data = await readRoom(request, code);
    requireHost(data);
    if (data.game?.state.phase === "finished") {
      throw new ApiError("NOT_ALLOWED", "Əvvəl lobbiyə qayıtmaq lazımdır");
    }
    if (data.game) return true; // "Başla" ikinci dəfə basılıb

    const { settings } = data.room;
    const online = data.players.filter((p) => isOnline(data.now, p)).map((p) => p.id);
    const state = newGame(online, settings);
    return db.startGame(data, state, phaseSeconds(state.phase, settings));
  });
}

export async function restartGame(request: Request, code: string): Promise<OkResponse> {
  return withRetry(ROOM_ATTEMPTS, async () => {
    const data = await readRoom(request, code);
    requireHost(data);
    if (!data.game) return true; // artıq lobbidədir
    if (data.game.state.phase !== "finished") {
      throw new ApiError("NOT_ALLOWED", "Oyun hələ bitməyib");
    }
    return db.updateRoom(data, { game_id: null });
  });
}

export async function advanceGame(request: Request, code: string): Promise<OkResponse> {
  await advanceIfDue(() => readRoom(request, code));
  return OK;
}

export async function submitAction(
  request: Request, code: string, { phaseId, kind, targetId }: ActionRequest,
): Promise<OkResponse> {
  const { game, actions, playerId } = await readRoom(request, code);
  const isReadyRequest = kind === "ready";

  if (game?.phaseId !== phaseId) {
    // Sonuncu "Hazıram"ın cavabı şəbəkədə itə bilər, təkrarı isə artıq növbəti mərhələdə gəlir.
    if (isReadyRequest && await db.hasReady(phaseId, playerId)) return OK;
    throw new ApiError("PHASE_OVER");
  }
  const action: Action = { playerId, kind, targetId };
  if (!isChoosable(game.state, action)) throw new ApiError("NOT_ALLOWED");

  const wasReady = actions.some((a) => a.playerId === playerId && a.kind === "ready");
  if (wasReady && !isReadyRequest) throw choiceLocked();
  const isWritten = wasReady || await db.submitAction(game, action);
  // Gecə seçimi mərhələni bitirmir. Səs və "Hazıram" sonuncu ola bilər.
  if (isWritten && !isReadyRequest && kind !== "vote") return OK;

  // Rədd olunan sorğu da versiyanı artırıb, yəni oyuna sonuncu yazan bu ola bilər.
  await advanceAfterWrite(() => readRoom(request, code));
  if (isWritten) return OK;

  if (!await db.hasReady(phaseId, playerId)) throw new ApiError("PHASE_OVER");
  if (isReadyRequest) return OK; // iki eyni sorğu birdən gəlib
  throw choiceLocked();
}

// Seçimin qaydası engine-dədir. "Hazıram" seçim deyil: gecə canlı olan hər kəs basa bilər.
function isChoosable(state: GameState, action: Action): boolean {
  if (action.kind !== "ready") return isAllowed(state, action);
  return state.phase === "night" && action.targetId === null
    && availableActions(state, action.playerId).length > 0;
}

const choiceLocked = () => new ApiError("NOT_ALLOWED", "\"Hazıram\" basandan sonra seçim dəyişmir");

function newGame(playerIds: string[], settings: RoomSettings): GameState {
  try {
    return createGame(playerIds, settings, rng);
  } catch (error) {
    if (error instanceof SettingsError) throw new ApiError("BAD_SETTINGS", error.message);
    throw error;
  }
}
