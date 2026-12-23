"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { RoomView } from "@/shared/types";
import { applyFixtureLobbyAction, fixtureStartBlock, joinFixtureLobby } from "@/client/fixtures/mock-lobby";
import { forgetLocalRoom, readLocalRoom, saveLocalRoom } from "@/client/fixtures/local-room";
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
    const result = joinFixtureLobby(room, name);
    if (result.room) update(result.room);
    return result.error;
  }

  if (!room && !ready) return <p role="status">Otaq açılır…</p>;
  if (!room) return <CodeEntry initialError="Bu kodla açıq otaq tapılmadı." />;
  if (!room.players.some((player) => player.id === room.meId)) return <NameEntry roomCode={code} onJoin={join} />;

  return <FixtureLobby room={room} onChange={update} onLeave={() => { forgetLocalRoom(code); router.push("/"); }} />;
}

export function PreviewLobby({ fixture, panel }: { fixture: RoomView; panel: LobbyPanel }) {
  const [room, setRoom] = useState(fixture);
  return <FixtureLobby room={room} initialPanel={panel} onChange={setRoom} onLeave={() => setRoom(fixture)} />;
}

function FixtureLobby({ room, initialPanel, onChange, onLeave }: {
  room: RoomView; initialPanel?: LobbyPanel; onChange: (next: RoomView) => void; onLeave: () => void;
}) {
  return <Lobby room={room} initialPanel={initialPanel} startBlockedReason={fixtureStartBlock(room)}
    onLeave={onLeave} onAction={(action) => {
      const { room: next, ...result } = applyFixtureLobbyAction(room, action);
      if (next) onChange(next);
      return result;
    }} />;
}

export function PreviewName({ code, occupied = false }: { code: string; occupied?: boolean }) {
  return <NameEntry roomCode={code} initialName={occupied ? "Murad" : undefined}
    initialError={occupied ? "Bu ad artıq istifadə olunur. Başqa ad seç." : undefined}
    onJoin={() => occupied ? "Bu ad artıq istifadə olunur. Başqa ad seç." : undefined} />;
}
