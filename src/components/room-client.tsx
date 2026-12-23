"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { RoomView } from "@/shared/types";
import { MAX_PLAYERS } from "@/shared/constants";
import { forgetLocalRoom, readLocalRoom, saveLocalRoom } from "@/client/fixtures/local-room";
import { lobbyPlayer } from "@/client/fixtures/rooms";
import { CodeEntry, NameEntry } from "./entry";
import { Lobby, type LobbyPanel } from "./lobby";

export function RoomClient({ code, fixture }: { code: string; fixture: RoomView | null }) {
  const router = useRouter();
  const [room, setRoom] = useState(fixture);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setRoom(readLocalRoom(code) ?? fixture);
    setReady(true);
  }, [code, fixture]);

  function update(next: RoomView) {
    setRoom(next);
    saveLocalRoom(next);
  }

  function join(name: string) {
    if (!room) return "Bu otaq tapılmadı.";
    if (room.players.length >= MAX_PLAYERS) return "Otaq doludur. Maksimum 20 nəfər qoşula bilər.";
    const normalized = name.toLocaleLowerCase("az");
    if (room.players.some((player) => player.name.normalize("NFC").toLocaleLowerCase("az") === normalized)) {
      return "Bu ad artıq istifadə olunur. Başqa ad seç.";
    }
    const id = `yerli-${Date.now()}-${room.players.length}`;
    update({ ...room, meId: id, canWriteTo: ["all"], players: [...room.players, lobbyPlayer(id, name)] });
  }

  if (!room && !ready) return <p role="status">Otaq açılır…</p>;
  if (!room) return <CodeEntry initialError="Bu kodla açıq otaq tapılmadı." />;
  if (!room.players.some((player) => player.id === room.meId)) return <NameEntry roomCode={code} onJoin={join} />;

  return <Lobby room={room} onChange={update} onLeave={() => { forgetLocalRoom(code); router.push("/"); }} />;
}

export function PreviewLobby({ fixture, panel }: { fixture: RoomView; panel: LobbyPanel }) {
  const [room, setRoom] = useState(fixture);
  return <Lobby room={room} initialPanel={panel} onChange={setRoom} onLeave={() => setRoom(fixture)} />;
}

export function PreviewName({ code, occupied = false }: { code: string; occupied?: boolean }) {
  return <NameEntry roomCode={code} initialError={occupied ? "Bu ad artıq istifadə olunur. Başqa ad seç." : undefined}
    onJoin={() => occupied ? "Bu ad artıq istifadə olunur. Başqa ad seç." : undefined} />;
}
