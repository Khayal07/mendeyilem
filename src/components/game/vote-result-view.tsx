"use client";

import { useState } from "react";
import { votesByTarget } from "@/client/day-view";
import { roleCards, type ActiveRoom } from "@/client/game-view";
import { PlayerName } from "../player-color";
import { Button } from "../ui";
import { GameFrame } from "./game-frame";
import { PublicBallots } from "./public-ballots";
import day from "./day.module.css";
import styles from "./game.module.css";

export function VoteResultView({ room, seconds, initiallyBallots = false }: {
  room: ActiveRoom; seconds: number | null; initiallyBallots?: boolean;
}) {
  const [details, setDetails] = useState(initiallyBallots);
  const { events, round, votes } = room.game;
  const result = events.find((event) => event.round === round && (event.type === "lynched" || event.type === "nobody_lynched"));
  const names = new Map(room.players.map((player) => [player.id, player.name]));
  const totals = votesByTarget(votes);

  if (details) return (
    <GameFrame room={room} seconds={seconds} title="Səslər" actions={<Button tone="secondary" onClick={() => setDetails(false)}>Geri</Button>}>
      <PublicBallots room={room} />
      <footer className={styles.footer}><Button tone="secondary" onClick={() => setDetails(false)}>Geri qayıt</Button></footer>
    </GameFrame>
  );

  const chosen = result?.type === "lynched" ? result : null;
  const name = chosen ? names.get(chosen.playerId) ?? "Oyunçu" : null;
  const title = name ? `${name} asıldı` : result?.type === "nobody_lynched" ? "Heç kim asılmadı" : "Səsvermə bitdi";

  return (
    <GameFrame room={room} seconds={seconds} title="Səsvermənin nəticəsi" variant="announcement">
      <div className={styles.morningPublic}>
        <p className={styles.eyebrow}>Səsvermə bitdi</p>
        <h1>{title}</h1>
        {chosen ? <p className={styles.muted}>
          {name} {totals.get(chosen.playerId) ?? 0} səs aldı.
          {room.settings.revealRoleOnDeath && chosen.role ? ` Rol: ${roleCards[chosen.role].name}.`
            : !room.settings.revealRoleOnDeath ? " Rol otaq ayarına görə gizlidir." : ""}
        </p> : result?.type === "nobody_lynched" && totals.size > 0 ? (
          <ul className={day.tallies} aria-label="Səs sayı">
            {Array.from(totals).sort((a, b) => b[1] - a[1]).map(([targetId, count]) => (
              <li key={targetId ?? "none"}><span>{targetId === null ? "Heç kim" : <PlayerName id={targetId}>{names.get(targetId) ?? "Oyunçu"}</PlayerName>}</span><strong>{count} səs</strong></li>
            ))}
          </ul>
        ) : result?.type === "nobody_lynched" ? <p className={styles.muted}>Bu raundda səs verilmədi.</p> : null}
      </div>
      <footer className={styles.morningFooter}>
        <Button tone="secondary" onClick={() => setDetails(true)}>Səslərə bax</Button>
        <p className={styles.muted}>Bir azdan növbəti mərhələ başlayacaq.</p>
      </footer>
    </GameFrame>
  );
}
