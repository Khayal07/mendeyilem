import { MAX_PLAYERS, MIN_PLAYERS } from "@/shared/constants";
import { MESSAGE_MAX_LENGTH } from "../../shared/api";
import type { ChatMessage, RoomView } from "@/shared/types";
import type { LobbyAction, LobbyActionResult } from "../lobby-actions";
import { ROOM_CODE_ALPHABET } from "../room-code";
import { readLocalRoom, saveLocalRoom } from "./local-room";
import { DEMO_CODE, lobbyPlayer, makeLocalRoom } from "./rooms";

type FixtureResult = LobbyActionResult & { room?: RoomView };

export function createFixtureLobby(name: string) {
  let code: string;
  do {
    code = Array.from({ length: 5 }, () => ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)]).join("");
  } while (code === DEMO_CODE || readLocalRoom(code));

  return saveLocalRoom(makeLocalRoom(code, name)) ? code : null;
}

export function joinFixtureLobby(room: RoomView, name: string, now = Date.now()): FixtureResult {
  if (room.game) return { error: "Bu nümunədə oyun artıq başlayıb." };
  if (room.players.length >= MAX_PLAYERS) return { error: "Otaq doludur. Maksimum 20 nəfər qoşula bilər." };
  const normalized = name.normalize("NFC").toLocaleLowerCase("az");
  if (room.players.some((player) => player.name.normalize("NFC").toLocaleLowerCase("az") === normalized)) {
    return { error: "Bu ad artıq istifadə olunur. Başqa ad seç." };
  }
  const id = `yerli-${now}-${room.players.length}`;
  return { room: { ...room, meId: id, canWriteTo: ["all"], players: [...room.players, lobbyPlayer(id, name)] } };
}

export function fixtureStartBlock(room: RoomView) {
  const online = room.players.filter((player) => player.online).length;
  if (online < MIN_PLAYERS) return "Başlamaq üçün ən azı 5 nəfər onlayn olmalıdır. 7 və daha çox tövsiyə edilir.";
  if (room.settings.mafiaCount !== "auto" && room.settings.mafiaCount * 3 >= online) {
    return "Mafiya sayı onlayn oyunçuların üçdə birindən az olmalıdır.";
  }
}

export function applyFixtureLobbyAction(room: RoomView, action: LobbyAction, now = Date.now()): FixtureResult {
  if (room.game) return { error: "Lobbi əməliyyatı üçün oyun bitməlidir." };

  const me = room.players.find((player) => player.id === room.meId);
  if (action.kind === "send") {
    if (!me || !room.canWriteTo.includes("all")) return { error: "Bu chata hazırda yaza bilməzsən." };
    const text = action.text.trim();
    if (!text || text.length > MESSAGE_MAX_LENGTH) return { error: `Mesaj 1–${MESSAGE_MAX_LENGTH} simvol olmalıdır.` };

    const sentRecently = room.messages.some((message) => {
      const age = now - Date.parse(message.createdAt);
      return message.playerId === me.id && age >= 0 && age < 1000;
    });
    if (sentRecently) return { error: "Bir saniyə gözlə və yenidən göndər." };

    const message: ChatMessage = {
      id: Math.max(0, ...room.messages.map(({ id }) => id)) + 1,
      channel: "all", playerId: me.id, name: me.name, text, createdAt: new Date(now).toISOString(),
    };
    return { room: { ...room, messages: [...room.messages, message].slice(-100), serverTime: message.createdAt } };
  }

  if (!me?.isHost) return { error: "Bu əməliyyatı yalnız host edə bilər." };
  if (action.kind === "settings") return { room: { ...room, settings: action.settings } };
  if (action.kind === "remove") {
    const player = room.players.find(({ id }) => id === action.playerId && id !== me.id);
    if (!player) return { error: "Oyunçu tapılmadı." };
    return {
      room: { ...room, players: room.players.filter(({ id }) => id !== player.id) },
      notice: `${player.name} otaqdan çıxarıldı.`,
    };
  }

  const error = fixtureStartBlock(room);
  return error ? { error } : { notice: "Oyun başlamağa hazırdır. Bu önizləmə lobbiyə qədər davam edir." };
}
