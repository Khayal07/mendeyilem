"use client";

import { useState } from "react";
import type { ActiveRoom } from "@/client/game-view";
import { applyNightFixture, sendFixtureGameMessage } from "@/client/fixtures/game";
import { GameScreen, type GamePanel } from "./game-screen";

export function PreviewGame({ fixture, panel }: { fixture: ActiveRoom; panel?: GamePanel }) {
  const [room, setRoom] = useState(fixture);
  return <GameScreen room={room} initialPanel={panel}
    onAction={(command) => {
      const result = applyNightFixture(room, command);
      if (result.room) setRoom(result.room);
      return result.error;
    }}
    onSend={(channel, text) => {
      const result = sendFixtureGameMessage(room, channel, text);
      if (result.room) setRoom(result.room);
      return result.error;
    }} />;
}
