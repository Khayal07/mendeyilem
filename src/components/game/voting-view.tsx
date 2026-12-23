"use client";

import { useRef, useState } from "react";
import { lastDayMessageId, voteProgress, votesByTarget, votingAction, type VoteCommand } from "@/client/day-view";
import { actionTargets, type ActiveRoom } from "@/client/game-view";
import { Button } from "../ui";
import { ChoiceRow } from "./choice-row";
import { DayChat, type DayDraft, type DaySend } from "./day-chat";
import { GameFrame } from "./game-frame";
import type { GameFeedback } from "./night-view";
import { PublicBallots } from "./public-ballots";
import styles from "./day.module.css";

export type VotePanel = "ballots" | "vote-chat";

// Telefonda bir bölmə görünür, masaüstündə chat həmişə yandadır.
export function VotingView({ room, seconds, initialPanel, onVote, onSend, draft, onDraft }: {
  room: ActiveRoom; seconds: number | null; initialPanel?: VotePanel;
  onVote?: (command: VoteCommand) => GameFeedback; onSend?: DaySend;
} & DayDraft) {
  // Müzakirədə mesaj yazan adam səsvermə açılanda chatda qalır.
  const [panel, setPanel] = useState<VotePanel | "choose">(initialPanel ?? (draft ? "vote-chat" : "choose"));
  const [seenMessageId, setSeenMessageId] = useState(() => lastDayMessageId(room));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const action = votingAction(room);
  const visible = !action && panel === "choose" ? "ballots" : panel;
  const targets = action ? actionTargets(action, room.players) : [];
  const totals = votesByTarget(room.game.votes);
  const { voted, alive } = voteProgress(room);
  const disabled = !action || !onVote || seconds === 0 || pending;
  const unread = visible !== "vote-chat" && lastDayMessageId(room) > seenMessageId;

  function open(next: VotePanel | "choose") {
    if (visible === "vote-chat" || next === "vote-chat") setSeenMessageId(lastDayMessageId(room));
    setPanel(next);
  }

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

  const voteLabel = (targetId: string | null) => {
    const count = totals.get(targetId) ?? 0;
    return action?.chosen && action.chosenId === targetId ? `Sənin səsin · ${count}` : `${count} səs`;
  };

  return (
    <GameFrame room={room} seconds={seconds} title="Səsvermə" variant={visible === "vote-chat" ? "normal" : "night"}>
      <div className={styles.voting} data-panel={visible === "vote-chat" ? "chat" : "vote"}>
        <nav className={styles.voteTabs} aria-label="Səsvermə bölmələri">
          {action && <Button tone="secondary" aria-pressed={visible === "choose"} onClick={() => open("choose")}>
            Səs ver{!action.chosen && <span className={styles.dot} role="img" aria-label="Hələ səs verməmisən" />}
          </Button>}
          <Button tone="secondary" className={styles.chatTab} aria-pressed={visible === "vote-chat"} onClick={() => open("vote-chat")}>
            Chat{unread && <span className={styles.dot} role="img" aria-label="Yeni mesaj var" />}
          </Button>
          <Button tone="secondary" aria-pressed={visible === "ballots"} onClick={() => open("ballots")}>Səslər</Button>
        </nav>
        <div className={styles.voteBody}>
          <section className={styles.votePane} aria-label="Səslər">
            <div className={styles.voteScroll}>
              {visible !== "ballots" && action ? (
                <ul className={styles.choiceList} aria-label="Səsvermə hədəfləri" tabIndex={0}>
                  {targets.map((player) => <ChoiceRow key={player.id} player={player} disabled={disabled}
                    selected={action.chosen && action.chosenId === player.id} label={voteLabel(player.id)}
                    onSelect={() => void vote(player.id)} />)}
                  <ChoiceRow selected={action.chosen && action.chosenId === null} disabled={disabled}
                    label={voteLabel(null)} onSelect={() => void vote(null)} />
                </ul>
              ) : <PublicBallots room={room} />}
            </div>
            <footer className={styles.dayFooter}>
              {error && <p className={styles.dayError} role="alert">{error}</p>}
              <p className={styles.progressText}>{voted} / {alive} səs verdi</p>
              <p className={styles.muted} role="status">{pending ? "Səs qeydə alınır…"
                : seconds === 0 ? "Səsvermə vaxtı bitdi."
                : !action ? "Yalnız izləyirsən. Səs verə bilməzsən."
                : "Hamı səs verəndə nəticə açılır. O vaxta qədər səsini dəyişə bilərsən."}</p>
            </footer>
          </section>
          <div className={styles.voteChat}><DayChat room={room} onSend={onSend} draft={draft} onDraft={onDraft} /></div>
        </div>
      </div>
    </GameFrame>
  );
}
