"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ActiveRoom } from "@/client/game-view";
import { applyNightFixture, sendFixtureGameMessage } from "@/client/fixtures/game";
import { applyVoteFixture } from "@/client/fixtures/day";
import { GameScreen, type GamePanel } from "./game-screen";

export function PreviewGame({ fixture, panel }: { fixture: ActiveRoom; panel?: GamePanel }) {
  const router = useRouter();
  const [room, setRoom] = useState(fixture);
  return <GameScreen room={room} initialPanel={panel}
    onReturnLobby={() => { router.push("/preview?ekran=host"); return undefined; }}
    onRemove={() => undefined}
    onLeave={() => { router.push("/preview?ekran=home"); return undefined; }}
    onAction={(command) => {
      const result = command.kind === "vote" ? applyVoteFixture(room, command) : applyNightFixture(room, command);
      if (result.room) setRoom(result.room);
      return result.error;
    }}
    onSend={(channel, text) => {
      const result = sendFixtureGameMessage(room, channel, text);
      if (result.room) setRoom(result.room);
      return result.error;
    }} />;
}
