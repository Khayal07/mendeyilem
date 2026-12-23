"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RoomApiError, joinRoom, roomApi, roomErrorMessage } from "@/client/api";
import { createRoomPolling, emptyRoomSnapshot } from "@/client/room-polling";
import { forgetRoomToken, readRoomToken, saveRoomToken } from "@/client/room-token";
import { MIN_PLAYERS } from "@/shared/constants";
import type { LobbyAction, LobbyActionResult } from "@/client/lobby-actions";
import { EntryFrame, NameEntry } from "./entry";
import { Lobby } from "./lobby";
import { Button, ButtonLink } from "./ui";
import styles from "./room-client.module.css";

function MissingRoom({ message }: { message?: string | null }) {
  return <EntryFrame title="Belə otaq yoxdur" back="/qosul" description={message && message !== "Belə otaq yoxdur" ? message : undefined}>
    <ButtonLink className={styles.retry} href="/qosul">Başqa otaq kodu yaz</ButtonLink>
  </EntryFrame>;
}

export function RoomClient({ code }: { code: string }) {
  const [token, setToken] = useState<string | null>();
  const [entryError, setEntryError] = useState<string>();
  const [missing, setMissing] = useState<string>();

  useEffect(() => {
    setToken(readRoomToken(code));
  }, [code]);

  async function join(name: string) {
    try {
      const result = await joinRoom(code, { name });
      saveRoomToken(result.code, result.token);
      setToken(result.token);
      return undefined;
    } catch (error) {
      if (error instanceof RoomApiError && error.status === 404) setMissing(error.message);
      return roomErrorMessage(error);
    }
  }

  if (missing) return <MissingRoom message={missing} />;
  if (token === undefined) return <p className={styles.notice} role="status">Otaq açılır…</p>;
  if (token === null) return <NameEntry roomCode={code} initialError={entryError} onJoin={join} />;

  return <RoomSession code={code} token={token} onUnauthorized={(message) => {
    forgetRoomToken(code, token);
    setEntryError(message);
    setToken(null);
  }} />;
}

function RoomSession({ code, token, onUnauthorized }: {
  code: string; token: string; onUnauthorized: (message?: string) => void;
}) {
  const router = useRouter();
  const api = useMemo(() => roomApi(code, token), [code, token]);
  const poller = useRef<ReturnType<typeof createRoomPolling>>(null);
  const [snapshot, setSnapshot] = useState(emptyRoomSnapshot);

  useEffect(() => {
    const sync = createRoomPolling({ request: api.state, publish: setSnapshot });
    poller.current = sync;
    const visibility = () => sync.setVisible(!document.hidden);
    const focus = () => { if (!document.hidden) sync.refresh(); };
    const online = () => sync.refresh(true);
    const offline = () => sync.disconnected();
    const activity = () => sync.activity();

    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", focus);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    window.addEventListener("pointerdown", activity, { passive: true });
    window.addEventListener("keydown", activity);
    window.addEventListener("scroll", activity, { passive: true, capture: true });
    visibility();

    return () => {
      sync.stop();
      poller.current = null;
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
      window.removeEventListener("scroll", activity, true);
    };
  }, [api]);

  useEffect(() => {
    if (snapshot.terminal === "unauthorized") onUnauthorized(snapshot.error ?? undefined);
  }, [snapshot.terminal, snapshot.error, onUnauthorized]);

  function mutationError(error: unknown) {
    if (error instanceof RoomApiError && (error.status === 401 || error.status === 404)) {
      poller.current?.failSession(error);
    } else if (!(error instanceof RoomApiError)) {
      poller.current?.disconnected();
    }
    return roomErrorMessage(error);
  }

  async function lobbyAction(action: LobbyAction): Promise<LobbyActionResult> {
    try {
      switch (action.kind) {
        case "settings": await api.settings(action.settings); break;
        case "remove": await api.remove({ playerId: action.playerId }); break;
        case "send": await api.message({ channel: "all", text: action.text }); break;
        case "start": return {};
      }
      poller.current?.refresh(true);
      return {};
    } catch (error) {
      return { error: mutationError(error) };
    }
  }

  async function leave() {
    try {
      await api.leave();
      poller.current?.stop();
      forgetRoomToken(code, token);
      router.push("/");
      return undefined;
    } catch (error) {
      return mutationError(error);
    }
  }

  if (snapshot.terminal === "missing") return <MissingRoom message={snapshot.error} />;
  if (snapshot.terminal) return null;
  if (snapshot.paused) return <EntryFrame title="Hələ buradasan?"
    description="10 dəqiqədir fəaliyyət yoxdur. Otaqdakı son vəziyyəti görmək üçün davam et." back="/">
    <Button className={styles.retry} onClick={() => poller.current?.resume()}>Davam et</Button>
  </EntryFrame>;

  const { room, offline, error } = snapshot;
  const minPlayers = room && room.players.filter((player) => player.online).length < MIN_PLAYERS
    ? `Başlamaq üçün ən azı ${MIN_PLAYERS} nəfər onlayn olmalıdır.` : undefined;

  return <>
    {offline ? <p className={styles.notice} role="status">Əlaqə yoxdur</p>
      : error ? <p className={styles.notice} role="alert">{error}</p> : null}
    {room ? <Lobby room={room} startBlockedReason={minPlayers} onAction={lobbyAction} onLeave={leave} />
      : !offline && !error ? <p className={styles.notice} role="status">Otaq açılır…</p> : null}
  </>;
}
