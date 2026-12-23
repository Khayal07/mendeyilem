"use client";

import { useState } from "react";
import { isMafia, roleCards, type ActiveRoom } from "@/client/game-view";
import { Button } from "../ui";
import { GameFrame } from "./game-frame";
import styles from "./game.module.css";

export function RoleReveal({ room, seconds, initiallyOpen = false }: {
  room: ActiveRoom; seconds: number | null; initiallyOpen?: boolean;
}) {
  const [opened, setOpened] = useState(initiallyOpen);
  const role = room.game.myRole;
  const card = role && roleCards[role];
  const hasRole = Boolean(card && room.players.some((player) => player.id === room.meId && player.status === "alive"));
  const visible = opened && hasRole && seconds !== 0;
  const teammates = visible && isMafia(role) ? room.players.filter((player) => player.id !== room.meId && isMafia(player.role)) : [];

  return (
    <GameFrame room={room} seconds={seconds} title="Rolun">
      <div className={styles.roleBody}>
        {visible && card ? (
          <div className={styles.roleCard}>
            <p className={styles.eyebrow}>Yalnız sən görürsən</p>
            <h2>{card.name}</h2>
            <p className={styles.side}>{card.side}</p>
            <p className={styles.roleDescription}>{card.description}</p>
            <p className={styles.muted}>{card.note}</p>
            {teammates.length > 0 && <div className={styles.teammates}>
              <h3>Mafiya yoldaşların</h3>
              <ul>{teammates.map((player) => <li key={player.id}>{player.name}{player.role === "don" && " · Don"}</li>)}</ul>
            </div>}
          </div>
        ) : hasRole ? (
          <>
            <div className={styles.closedCard} aria-hidden="true" />
            <p className={styles.rolePrompt}>Ekranı yalnız sən görəndə kartı aç.</p>
          </>
        ) : (
          <div className={styles.infoCard}>
            <p className={styles.eyebrow}>Oyunu izləyirsən</p>
            <p>Bu oyunda sənə rol verilmir.</p>
          </div>
        )}
      </div>
      <footer className={styles.footer}>
        {hasRole && (visible
          ? <Button tone="secondary" onClick={() => setOpened(false)}>Gizlət</Button>
          : <Button onClick={() => setOpened(true)} disabled={seconds === 0}>Rolumu göstər</Button>)}
        <p className={styles.muted}>{seconds === 0 ? "Gecə başlayır." : "Vaxt bitəndə gecə başlayacaq."}</p>
      </footer>
    </GameFrame>
  );
}
