"use client";

import { useState } from "react";
import type { Channel } from "@/shared/types";
import type { ActiveRoom, NightCommand } from "@/client/game-view";
import type { VoteCommand } from "@/client/day-view";
import { usePhaseSeconds } from "../phase-timer";
import { MorningView } from "./morning-view";
import { NightView, type GameFeedback, type NightPanel } from "./night-view";
import { RoleReveal } from "./role-reveal";
import { DiscussionView } from "./discussion-view";
import { VotingView, type VotePanel } from "./voting-view";
import { VoteResultView } from "./vote-result-view";
import { FinishedView } from "./finished-view";
import { GameMenu, GameMenuProvider } from "./game-menu";
import { PlayerColors } from "../player-color";

export type GamePanel = NightPanel | VotePanel | "role" | "personal" | "players";

type GameScreenProps = {
  room: ActiveRoom; observedAt?: number; initialPanel?: GamePanel;
  onAction?: (command: NightCommand | VoteCommand) => GameFeedback;
  onSend?: (channel: Channel, text: string) => GameFeedback;
  onReturnLobby?: () => GameFeedback;
  onLeave?: () => GameFeedback;
  onRemove?: (playerId: string) => GameFeedback;
};

export function GameScreen(props: GameScreenProps) {
  const { room, onLeave, onRemove } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const isPlaying = room.game.phase !== "finished"; // finalın öz çıxış düyməsi var

  return <PlayerColors players={room.players}>
    <GameMenuProvider value={isPlaying && onLeave ? () => setMenuOpen(true) : undefined}>
      <PhaseView {...props} />
    </GameMenuProvider>
    {isPlaying && menuOpen && <GameMenu room={room} onClose={() => setMenuOpen(false)} onLeave={onLeave} onRemove={onRemove} />}
  </PlayerColors>;
}

function PhaseView({ room, observedAt, initialPanel, onAction, onSend, onReturnLobby, onLeave }: GameScreenProps) {
  const { id, phase, phaseId, phaseEndsAt } = room.game;
  const seconds = usePhaseSeconds(room.serverTime, phaseEndsAt, observedAt);
  const [draft, setDraft] = useState(""); // müzakirədən səsverməyə keçəndə yazılan mesaj qalır
  const key = `${room.code}:${room.meId}:${id}:${phaseId}`;

  switch (phase) {
    case "role_reveal": return <RoleReveal key={key} room={room} seconds={seconds} initiallyOpen={initialPanel === "role"} />;
    case "night": return <NightView key={key} room={room} seconds={seconds} onAction={onAction} onSend={onSend}
      initialPanel={initialPanel === "chat" || initialPanel === "hidden" ? initialPanel : "choice"} />;
    case "morning": return <MorningView key={key} room={room} seconds={seconds} initiallyPersonal={initialPanel === "personal"} />;
    case "discussion": return <DiscussionView key={key} room={room} seconds={seconds} initialPlayers={initialPanel === "players"}
      onSend={onSend} draft={draft} onDraft={setDraft} />;
    case "voting": return <VotingView key={key} room={room} seconds={seconds}
      initialPanel={initialPanel === "ballots" || initialPanel === "vote-chat" ? initialPanel : undefined}
      onVote={onAction} onSend={onSend} draft={draft} onDraft={setDraft} />;
    case "vote_result": return <VoteResultView key={key} room={room} seconds={seconds} initiallyBallots={initialPanel === "ballots"} />;
    case "finished": return <FinishedView key={key} room={room} initiallyChat={initialPanel === "chat"} onSend={onSend}
      onReturnLobby={onReturnLobby} onLeave={onLeave} />;
    default: return null;
  }
}
