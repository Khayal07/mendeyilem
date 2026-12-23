"use client";

import { useRef, useState } from "react";
import type { Winner } from "@/shared/types";
import { roleCards, type ActiveRoom } from "@/client/game-view";
import { Button, PlayerRow } from "../ui";
import { DayChat, type DaySend } from "./day-chat";
import { GameFrame } from "./game-frame";
import type { GameFeedback } from "./night-view";
import day from "./day.module.css";
import styles from "./game.module.css";

const winnerLabel = {
  town: "Şəhər qalib gəldi",
  mafia: "Mafiya qalib gəldi",
  maniac: "Manyak qalib gəldi",
  draw: "Heç-heçə",
} satisfies Record<Winner, string>;

export function FinishedView({ room, initiallyChat, onSend, onReturnLobby, onLeave }: {
  room: ActiveRoom; initiallyChat?: boolean; onSend?: DaySend; onReturnLobby?: () => GameFeedback; onLeave?: () => void;
}) {
  const [chatOpen, setChatOpen] = useState(Boolean(initiallyChat));
  const [returning, setReturning] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const host = room.players.some((player) => player.id === room.meId && player.isHost);
  const { winner } = room.game;

  async function returnToLobby() {
    if (!host || !onReturnLobby || inFlight.current) return;
    inFlight.current = true;
    setReturning(true);
    setError(undefined);
    try {
      setError(await onReturnLobby());
    } catch {
      setError("Lobbiyə qayıtmaq alınmadı. Yenidən cəhd et.");
    } finally {
      inFlight.current = false;
      setReturning(false);
    }
  }

  return (
    <GameFrame room={room} seconds={null} title={chatOpen ? "Chat" : "Final"}
      actions={<Button tone="secondary" disabled={returning} onClick={() => setChatOpen(!chatOpen)}>{chatOpen ? "Geri" : "Chat"}</Button>}>
      {chatOpen ? <DayChat room={room} onSend={onSend} /> : (
        <>
          <section className={day.finalRoles} aria-label="Oyunçuların rolları">
            <h2>{winner ? winnerLabel[winner] : "Oyun bitdi"}</h2>
            <p className={day.muted}>Bütün rollar açıldı.</p>
            <ul className={day.rows}>
              {room.players.map((player) => player.role ? <PlayerRow key={player.id} player={player} meId={room.meId}
                action={<span className={day.muted}>{roleCards[player.role].name}</span>} /> : null)}
            </ul>
          </section>
          <footer className={styles.footer}>
            {error && <p className={day.dayError} role="alert">{error}</p>}
            {host ? <Button disabled={returning || !onReturnLobby} onClick={() => void returnToLobby()}>
              {returning ? "Lobbiyə qayıdırıq…" : "Lobbiyə qayıt"}
            </Button> : <p className={day.muted}>Yeni oyunu host başlada bilər.</p>}
            {onLeave && <Button tone="secondary" disabled={returning} onClick={onLeave}>Otaqdan çıx</Button>}
          </footer>
        </>
      )}
    </GameFrame>
  );
}
