"use client";

import { useState } from "react";
import type { ActiveRoom } from "@/client/game-view";
import { Button, PlayerRow } from "../ui";
import { DayChat, type DayDraft, type DaySend } from "./day-chat";
import { GameFrame } from "./game-frame";
import styles from "./day.module.css";

const playerStatus = { alive: "Sağdır", dead: "Ölü", waiting: "İzləyir" };

export function DiscussionView({ room, seconds, initialPlayers = false, onSend, draft, onDraft }: {
  room: ActiveRoom; seconds: number | null; initialPlayers?: boolean; onSend?: DaySend;
} & DayDraft) {
  const [showPlayers, setShowPlayers] = useState(initialPlayers);
  return (
    <GameFrame room={room} seconds={seconds} title="Müzakirə">
      <nav className={styles.tabs} aria-label="Müzakirə bölmələri">
        <Button tone="secondary" aria-pressed={!showPlayers} onClick={() => setShowPlayers(false)}>Ümumi chat</Button>
        <Button tone="secondary" aria-pressed={showPlayers} onClick={() => setShowPlayers(true)}>Oyunçular ({room.players.length})</Button>
      </nav>
      <div className={styles.discussion} data-players={showPlayers}>
        <div className={styles.discussionChat}><DayChat room={room} onSend={onSend} draft={draft} onDraft={onDraft} /></div>
        <section className={styles.roster} aria-label="Oyunçular">
          <h2>Oyunçular</h2>
          <ul className={styles.rows}>
            {room.players.map((player) => <PlayerRow key={player.id} player={player} meId={room.meId}
              action={<span className={styles.muted}>{playerStatus[player.status]}</span>} />)}
          </ul>
        </section>
      </div>
    </GameFrame>
  );
}
