import type { Channel, RoomSettings, RoomView } from "./types";

// API müqaviləsi: ARCHITECTURE.md §6. Token hər sorğuda
// "Authorization: Bearer <token>" başlığında gedir (otaq yaratmaq və girişdən başqa).

export const NAME_MAX_LENGTH = 20;
export const MESSAGE_MAX_LENGTH = 500;

// POST /api/rooms və POST /api/rooms/:code/join
export interface JoinRequest {
  name: string;
}
export interface JoinResponse {
  code: string;
  token: string;     // localStorage-da otaq koduna görə saxlanır
  playerId: string;
}

// GET /api/rooms/:code/state?after={son mesajın id-si}
export type StateResponse = RoomView;

// PATCH /api/rooms/:code/settings: həmişə tam ayarlar göndərilir
export type SettingsRequest = RoomSettings;

// POST /api/rooms/:code/messages: kanal RoomView.canWriteTo-dan seçilir
export interface MessageRequest {
  channel: Channel;
  text: string;
}

// POST /api/rooms/:code/remove
export interface RemoveRequest {
  playerId: string;
}

// settings, messages, leave (gövdəsiz) və remove cavabı
export interface OkResponse {
  ok: true;
}

export type ErrorCode =
  | "BAD_REQUEST"    // sorğunun forması səhvdir
  | "BAD_SETTINGS"
  | "UNAUTHORIZED"   // token yaramır: tokeni sil, ad ekranını aç
  | "NOT_HOST"
  | "NOT_ALLOWED"
  | "NOT_FOUND"
  | "NAME_TAKEN"
  | "ROOM_FULL"
  | "PHASE_OVER"
  | "TOO_FAST"
  | "INTERNAL";      // yenidən cəhd et

export interface ErrorResponse {
  error: { code: ErrorCode; message: string };
}
