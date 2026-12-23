"use client";

import { useState } from "react";
import { morningEvents, roleCards, type ActiveRoom } from "@/client/game-view";
import { Button } from "../ui";
import { GameFrame } from "./game-frame";
import styles from "./game.module.css";

const checkResult = { mafia: "Mafiya", maniac: "Manyak", clean: "Təmiz" };

export function MorningView({ room, seconds, initiallyPersonal = false }: {
  room: ActiveRoom; seconds: number | null; initiallyPersonal?: boolean;
}) {
  const [personalOpen, setPersonalOpen] = useState(initiallyPersonal);
  const { deaths, quiet, personal } = morningEvents(room.game.events, room.game.round);
  const names = new Map(room.players.map((player) => [player.id, player.name]));
  const deadNames = deaths.map((event) => names.get(event.playerId) ?? "Oyunçu");
  const publicTitle = deadNames.length === 1 ? `${deadNames[0]} öldü`
    : deadNames.length > 1 ? "Gecənin itkiləri" : "Şəhər oyandı";

  if (personalOpen) return (
    <GameFrame room={room} seconds={seconds} title="Şəxsi">
      <div className={styles.morningPrivate}>
        {!personal.length && <p className={styles.infoCard}>Bu gecə sənə aid xəbər yoxdur</p>}
        {personal.map((event) => event.type === "blocked" ? (
          <div className={styles.infoCard} key={event.id}>
            <p className={styles.eyebrow}>Yalnız sən görürsən</p>
            <h2>Bu gecə bloklandın</h2>
            <p>Gecə hərəkətin baş tutmadı.</p>
          </div>
        ) : (
          <div className={styles.check} key={event.id}>
            <p className={styles.eyebrow}>Yoxlamanın nəticəsi</p>
            <h2>{names.get(event.playerId) ?? "Oyunçu"}</h2>
            <div className={styles.infoCard}>
              <h3>{checkResult[event.result]}</h3>
              <p>Bu cavabı yalnız sən görürsən.</p>
            </div>
          </div>
        ))}
      </div>
      <footer className={styles.footer}><Button tone="secondary" onClick={() => setPersonalOpen(false)}>Gizlət</Button></footer>
    </GameFrame>
  );

  return (
    <GameFrame room={room} seconds={seconds} title="Səhər" variant="morning">
      <div className={styles.morningPublic}>
        <p className={styles.eyebrow}>Səhər</p>
        <h1>{publicTitle}</h1>
        {deaths.length > 0 ? (
          <ul className={styles.deaths}>
            {deaths.map((event, i) => (
              <li key={event.id}>
                {deaths.length > 1 && <strong>{deadNames[i]} </strong>}
                {room.settings.revealRoleOnDeath && event.role ? `Rol: ${roleCards[event.role].name}`
                  : !room.settings.revealRoleOnDeath ? "Rol otaq ayarına görə gizlidir." : null}
              </li>
            ))}
          </ul>
        ) : <p className={styles.muted}>{quiet ? `Bu gecə heç kim ölmədi. ${room.players.filter((player) => player.status === "alive").length} oyunçu sağdır.`
          : "Gecə bitdi."}</p>}
      </div>
      <footer className={styles.morningFooter}>
        <Button tone="secondary" onClick={() => setPersonalOpen(true)}>Şəxsi</Button>
        <p className={styles.muted}>Bir azdan müzakirə başlayacaq.</p>
      </footer>
    </GameFrame>
  );
}
