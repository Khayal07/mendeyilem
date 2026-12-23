"use client";

import { useState } from "react";
import type { Channel } from "@/shared/types";
import type { ActiveRoom } from "@/client/game-view";
import { Chat } from "../chat";
import { Button } from "../ui";
import styles from "./day.module.css";

export type DaySend = (channel: Channel, text: string) => string | undefined | Promise<string | undefined>;

export type DayDraft = { draft?: string; onDraft?: (text: string) => void };

export function DayChat({ room, onSend, draft, onDraft }: { room: ActiveRoom; onSend?: DaySend } & DayDraft) {
  const canReadDead = room.game.phase !== "finished" && room.players.some((player) =>
    player.id === room.meId && player.status === "dead");
  const [showGeneral, setShowGeneral] = useState(false);
  const channel = canReadDead && !showGeneral ? "dead" : "all";
  const writable = !!onSend && room.canWriteTo.includes(channel);

  return (
    <div className={styles.chatPanel}>
      {canReadDead && <nav className={styles.tabs} aria-label="Chat kanalları">
        <Button tone="secondary" aria-pressed={channel === "all"} onClick={() => setShowGeneral(true)}>Ümumi chat</Button>
        <Button tone="secondary" aria-pressed={channel === "dead"} onClick={() => setShowGeneral(false)}>Ölülərin chatı</Button>
      </nav>}
      <Chat key={channel} title={channel === "dead" ? "Ölülərin chatı" : "Ümumi chat"} meId={room.meId}
        messages={room.messages.filter((message) => message.channel === channel)}
        readNotice={channel === "dead" ? "Bu söhbəti yalnız ölənlər oxuya bilər." : "Bu söhbəti hamı oxuya bilər."}
        onSend={writable ? (text) => onSend?.(channel, text) : undefined} draft={draft} onDraft={onDraft} />
    </div>
  );
}
