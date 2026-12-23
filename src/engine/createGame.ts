import {
  DON_MIN_MAFIA, MAFIA_TABLE, MAX_PLAYERS, MIN_PLAYERS, ROLE_MIN_PLAYERS,
} from "../shared/constants";
import type { Role, RoomSettings } from "../shared/types";
import type { GameState, Rng } from "./types";

// Mesaj hosta göstərilən səbəbdir.
export class SettingsError extends Error {
  override name = "SettingsError";
}

export function createGame(playerIds: string[], settings: RoomSettings, rng: Rng): GameState {
  const roles = shuffle(buildRoles(playerIds.length, settings), rng);

  return {
    phase: "role_reveal",
    round: 1,
    players: playerIds.map((id, i) => ({ id, role: roles[i], alive: true })),
    events: [],
    votes: [],
    lastDoctorTargetId: null,
    doctorSelfSaveUsed: false,
    lastMistressTargetId: null,
    quietRounds: 0,
    winner: null,
  };
}

function buildRoles(playerCount: number, settings: RoomSettings): Role[] {
  if (playerCount < MIN_PLAYERS) {
    throw new SettingsError(`Oyun üçün ən azı ${MIN_PLAYERS} oyunçu lazımdır`);
  }
  if (playerCount > MAX_PLAYERS) {
    throw new SettingsError(`Oyunda ən çoxu ${MAX_PLAYERS} oyunçu ola bilər`);
  }

  const mafiaCount =
    settings.mafiaCount === "auto" ? autoMafiaCount(playerCount) : settings.mafiaCount;
  if (mafiaCount * 3 >= playerCount) {
    throw new SettingsError("Mafiya sayı oyunçuların üçdə birindən az olmalıdır");
  }

  const roles: Role[] = Array<Role>(mafiaCount).fill("mafia");
  if (settings.roles.don && mafiaCount >= DON_MIN_MAFIA) roles[0] = "don";

  roles.push("commissar");
  for (const role of ["doctor", "mistress", "maniac"] as const) {
    if (settings.roles[role] && playerCount >= ROLE_MIN_PLAYERS[role]) roles.push(role);
  }

  while (roles.length < playerCount) roles.push("citizen");
  return roles;
}

function autoMafiaCount(playerCount: number): number {
  return Math.max(
    ...MAFIA_TABLE.filter((row) => playerCount >= row.minPlayers).map((row) => row.mafia),
  );
}

// Fisher-Yates: hər sıralanma eyni ehtimallıdır.
function shuffle<T>(items: T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
