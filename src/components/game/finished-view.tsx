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
  room: ActiveRoom; initiallyChat?: boolean; onSend?: DaySend; onReturnLobby?: () => GameFeedback; onLeave?: () => GameFeedback;
}) {
  const [chatOpen, setChatOpen] = useState(Boolean(initiallyChat));
  const [pending, setPending] = useState<"return" | "leave">();
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const host = room.players.some((player) => player.id === room.meId && player.isHost);
  const { winner } = room.game;

  async function submit(kind: "return" | "leave", action?: () => GameFeedback) {
    if (!action || inFlight.current) return;
    inFlight.current = true;
    setPending(kind);
    setError(undefined);
    try {
      setError(await action());
    } catch {
      setError(kind === "return" ? "Lobbiyə qayıtmaq alınmadı. Yenidən cəhd et." : "Otaqdan çıxmaq alınmadı. Yenidən cəhd et.");
    } finally {
      inFlight.current = false;
      setPending(undefined);
    }
  }

  return (
    <GameFrame room={room} seconds={null} title={chatOpen ? "Chat" : "Final"}
      actions={<Button tone="secondary" disabled={Boolean(pending)} onClick={() => setChatOpen(!chatOpen)}>{chatOpen ? "Geri" : "Chat"}</Button>}>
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
            {host ? <Button disabled={Boolean(pending) || !onReturnLobby} onClick={() => void submit("return", onReturnLobby)}>
              {pending === "return" ? "Lobbiyə qayıdırıq…" : "Lobbiyə qayıt"}
            </Button> : <p className={day.muted}>Yeni oyunu host başlada bilər.</p>}
            {onLeave && <Button tone="secondary" disabled={Boolean(pending)} onClick={() => void submit("leave", onLeave)}>
              {pending === "leave" ? "Otaqdan çıxırıq…" : "Otaqdan çıx"}
            </Button>}
          </footer>
        </>
      )}
    </GameFrame>
  );
}
