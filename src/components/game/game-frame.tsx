import type { ReactNode } from "react";
import type { ActiveRoom } from "@/client/game-view";
import { PHASE_SECONDS } from "@/shared/constants";
import { TimerValue } from "../phase-timer";
import { GameMenuButton } from "./game-menu";
import styles from "./game.module.css";

export function GameFrame({ room, seconds, title, actions, variant = "normal", children }: {
  room: ActiveRoom; seconds: number | null; title: string; actions?: ReactNode;
  variant?: "normal" | "night" | "hidden" | "morning" | "announcement"; children: ReactNode;
}) {
  const { phase, round } = room.game;
  const roundLabel = phase === "finished" ? "OYUN BİTDİ" : round <= 2 ? `${round}-ci raund` : `Raund ${round}`;
  const duration = phase === "finished" ? undefined
    : phase === "voting" ? room.settings.votingSeconds : PHASE_SECONDS[phase];
  const announcement = variant === "morning" || variant === "announcement";
  const mini = announcement || variant === "hidden";

  return (
    <section className={styles.scene} data-phase={phase} data-variant={variant}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.top}>
            <p className={styles.code}>{room.code}{(announcement || !mini && phase !== "night") && <span> / {roundLabel}</span>}</p>
            {actions && <div className={styles.headerActions}>{actions}</div>}
            {announcement && <TimerValue seconds={seconds} />}
            <GameMenuButton />
          </div>
          {!mini && <>
            <div className={styles.phaseLine}>
              <h1>{title}</h1>
              {phase === "night" && <span className={styles.muted}>{roundLabel}</span>}
              {phase !== "finished" && <TimerValue seconds={seconds} />}
            </div>
            {duration && seconds !== null && <progress className={styles.progress}
              max={duration} value={Math.min(duration, seconds)} aria-label="Mərhələnin qalan vaxtı" />}
          </>}
        </header>
        {children}
      </div>
    </section>
  );
}
