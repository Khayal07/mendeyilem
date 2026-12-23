"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { RoomView } from "@/shared/types";
import { applyFixtureLobbyAction, fixtureStartBlock, joinFixtureLobby } from "@/client/fixtures/mock-lobby";
import { makeDemoRoom } from "@/client/fixtures/rooms";
import { CodeEntry, NameEntry } from "./entry";
import { Lobby, type LobbyPanel } from "./lobby";

export function PreviewLobby({ fixture, panel }: { fixture: RoomView; panel: LobbyPanel }) {
  const [room, setRoom] = useState(fixture);
  return <Lobby room={room} initialPanel={panel} startBlockedReason={fixtureStartBlock(room)}
    onLeave={() => setRoom(fixture)} onAction={(action) => {
      const { room: next, ...result } = applyFixtureLobbyAction(room, action);
      if (next) setRoom(next);
      return result;
    }} />;
}

export function PreviewName({ code, occupied = false }: { code?: string; occupied?: boolean }) {
  const router = useRouter();
  return <NameEntry roomCode={code} initialName={occupied ? "Murad" : undefined}
    initialError={occupied ? "Bu ad artıq istifadə olunur. Başqa ad seç." : undefined}
    onJoin={(name) => {
      if (code) {
        const { error } = joinFixtureLobby(makeDemoRoom("visitor"), name);
        if (error) return error;
      }
      router.push(code ? "/preview?ekran=guest" : "/preview?ekran=host");
    }} />;
}

export function PreviewCode({ initialError }: { initialError?: string }) {
  const router = useRouter();
  return <CodeEntry initialError={initialError} onCode={() => router.push("/preview?ekran=name")} />;
}
