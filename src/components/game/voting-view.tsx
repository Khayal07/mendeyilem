"use client";

import { useRef, useState } from "react";
import { votesByTarget, votingAction, type VoteCommand } from "@/client/day-view";
import { actionTargets, type ActiveRoom } from "@/client/game-view";
import { Button } from "../ui";
import { ChoiceRow } from "./choice-row";
import { DayChat, type DaySend } from "./day-chat";
import { GameFrame } from "./game-frame";
import type { GameFeedback } from "./night-view";
import { PublicBallots } from "./public-ballots";
import styles from "./day.module.css";

export type VotePanel = "ballots" | "vote-chat";

export function VotingView({ room, seconds, initialPanel, onVote, onSend }: {
  room: ActiveRoom; seconds: number | null; initialPanel?: VotePanel;
  onVote?: (command: VoteCommand) => GameFeedback; onSend?: DaySend;
}) {
  const [panel, setPanel] = useState<VotePanel | "choose">(initialPanel ?? "choose");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const action = votingAction(room);
  const visible = !action && panel === "choose" ? "ballots" : panel;
  const targets = action ? actionTargets(action, room.players) : [];
  const totals = votesByTarget(room.game.votes);
  const disabled = !action || !onVote || seconds === 0 || pending;

  async function vote(targetId: string | null) {
    if (disabled || !onVote || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(undefined);
    try {
      setError(await onVote({ phaseId: room.game.phaseId, kind: "vote", targetId }));
    } catch {
      setError("Səs qeydə alınmadı. Yenidən cəhd et.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <GameFrame room={room} seconds={seconds} title={visible === "vote-chat" ? "Chat" : "Səsvermə"}
      variant={visible === "vote-chat" ? "normal" : "night"}
      actions={visible === "vote-chat" ? <Button tone="secondary" onClick={() => setPanel("choose")}>Geri</Button> : undefined}>
      {visible === "vote-chat" ? <DayChat room={room} onSend={onSend} /> : (
        <div className={styles.voting}>
          {action && <nav className={styles.tabs} aria-label="Səsvermə bölmələri">
            <Button tone="secondary" aria-pressed={visible === "choose"} onClick={() => setPanel("choose")}>Səs ver</Button>
            <Button tone="secondary" aria-pressed={visible === "ballots"} onClick={() => setPanel("ballots")}>Səslərə bax</Button>
          </nav>}
          <div className={styles.voteScroll}>
            {visible === "choose" && action ? (
              <ul className={styles.choiceList} aria-label="Səsvermə hədəfləri" tabIndex={0}>
                {targets.map((player) => {
                  const selected = action.chosen && action.chosenId === player.id;
                  return <ChoiceRow key={player.id} player={player} selected={selected} disabled={disabled}
                    label={selected ? `Sənin səsin · ${totals.get(player.id) ?? 0}` : `${totals.get(player.id) ?? 0} səs`}
                    onSelect={() => void vote(player.id)} />;
                })}
                <ChoiceRow selected={action.chosen && action.chosenId === null} disabled={disabled}
                  label={action.chosen && action.chosenId === null ? `Sənin səsin · ${totals.get(null) ?? 0}` : `${totals.get(null) ?? 0} səs`}
                  onSelect={() => void vote(null)} />
              </ul>
            ) : <PublicBallots room={room} />}
          </div>
          <footer className={styles.dayFooter}>
            {error && <p className={styles.dayError} role="alert">{error}</p>}
            <p className={styles.muted} role="status">{pending ? "Səs qeydə alınır…" : !action ? "Yalnız izləyirsən. Səs verə bilməzsən."
              : seconds === 0 ? "Səsvermə vaxtı bitdi." : "Vaxt bitənədək səsini dəyişə bilərsən."}</p>
            <Button tone="secondary" disabled={pending} onClick={() => setPanel("vote-chat")}>Ümumi chatı aç</Button>
          </footer>
        </div>
      )}
    </GameFrame>
  );
}
