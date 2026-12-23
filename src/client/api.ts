import type {
  ActionRequest, ErrorCode, ErrorResponse, JoinRequest, JoinResponse, MessageRequest,
  OkResponse, RemoveRequest, SettingsRequest, StateResponse,
} from "../shared/api";

export class RoomApiError extends Error {
  constructor(readonly status: number, readonly code: ErrorCode | undefined, message: string) {
    super(message);
    this.name = "RoomApiError";
  }
}

async function request<T>(path: string, options: {
  method: "GET" | "POST" | "PATCH"; token?: string; body?: object; signal?: AbortSignal;
}): Promise<T> {
  const { method, token, body, signal } = options;
  const headers = new Headers({ Accept: "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (body) headers.set("Content-Type", "application/json");

  const response = await fetch(`/api/rooms${path}`, {
    method, headers, signal, cache: "no-store", body: body ? JSON.stringify(body) : undefined,
  });
  const data: T | ErrorResponse | null = await response.json().catch(() => null);
  if (response.ok && data && !("error" in Object(data))) return data as T;

  const error = (data as ErrorResponse | null)?.error;
  throw new RoomApiError(response.status, error?.code, error?.message ?? "Sorğu alınmadı. Yenidən cəhd et.");
}

export function roomErrorMessage(error: unknown) {
  return error instanceof RoomApiError ? error.message : "Əlaqə yoxdur";
}

export function createRoom(body: JoinRequest) {
  return request<JoinResponse>("", { method: "POST", body });
}

export function joinRoom(code: string, body: JoinRequest) {
  return request<JoinResponse>(`/${encodeURIComponent(code)}/join`, { method: "POST", body });
}

export function roomApi(code: string, token: string) {
  const room = `/${encodeURIComponent(code)}`;
  const post = (route: string, body?: MessageRequest | RemoveRequest | ActionRequest) =>
    request<OkResponse>(`${room}/${route}`, { method: "POST", token, body });

  return {
    state: (after: number, signal?: AbortSignal) =>
      request<StateResponse>(`${room}/state?after=${after}`, { method: "GET", token, signal }),
    settings: (body: SettingsRequest) => request<OkResponse>(`${room}/settings`, { method: "PATCH", token, body }),
    message: (body: MessageRequest) => post("messages", body),
    remove: (body: RemoveRequest) => post("remove", body),
    leave: () => post("leave"),
    start: () => post("start"),
    action: (body: ActionRequest) => post("action", body),
    advance: () => post("advance"),
    restart: () => post("restart"),
  };
}
