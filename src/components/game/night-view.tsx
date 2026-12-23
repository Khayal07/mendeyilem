"use client";

import { useRef, useState } from "react";
import type { Channel } from "@/shared/types";
import {
  actionTargets, isMafia, nightChoiceText, nightModeName, nightQuestion, nightSelections,
  type ActiveRoom, type NightCommand, type NightSelection,
} from "@/client/game-view";
import { Button } from "../ui";
import { Chat } from "../chat";
import { ChoiceRow } from "./choice-row";
import { GameFrame } from "./game-frame";
import styles from "./game.module.css";

export type GameFeedback = string | undefined | Promise<string | undefined>;
export type NightPanel = "choice" | "chat" | "hidden";

function NightChat({ room, channel, setChannel, send, liveMafia, canReadDead }: {
  room: ActiveRoom; channel: Channel; setChannel: (channel: Channel) => void;
  send?: (channel: Channel, text: string) => GameFeedback;
  liveMafia: boolean; canReadDead: boolean;
}) {
  const label = channel === "mafia" ? "Mafiya chatı" : channel === "dead" ? "Ölülərin chatı" : "Ümumi chat";
  const write = send && room.canWriteTo.includes(channel);
  const names = new Map(room.players.map((player) => [player.id, player.name]));

  return (
    <div className={styles.chatBody}>
      {channel === "mafia" && liveMafia && (
        <section className={styles.teamChoices} aria-label="Komanda seçimləri">
          <h2 className={styles.eyebrow}>Komanda seçimləri</h2>
          {room.game.mafiaVotes.length ? <ul>{room.game.mafiaVotes.map(({ voterId, targetId }) => (
            <li key={voterId}><span>{voterId === room.meId ? "Sən" : names.get(voterId) ?? "Oyunçu"}</span>
              <strong>{targetId === null ? "Heç kim" : names.get(targetId) ?? "Oyunçu"}</strong></li>
          ))}</ul> : <p className={styles.muted}>Hələ seçim yoxdur.</p>}
        </section>
      )}
      {(liveMafia || canReadDead) && (
        <Button tone="secondary" onClick={() => setChannel(channel === "all" ? liveMafia ? "mafia" : "dead" : "all")}>
          {channel !== "all" ? "Ümumi chatı oxu" : liveMafia ? "Komanda chatına qayıt" : "Ölülərin chatını aç"}
        </Button>
      )}
      <Chat key={channel} title={label} meId={room.meId} messages={room.messages.filter((message) => message.channel === channel)}
        readNotice={channel === "mafia" ? "Yalnız sağ qalan mafiya üzvləri görür." : undefined}
        onSend={write ? (text) => send(channel, text) : undefined} />
    </div>
  );
}

export function NightView({ room, seconds, initialPanel = "choice", onAction, onSend }: {
  room: ActiveRoom; seconds: number | null; initialPanel?: NightPanel;
  onAction?: (action: NightCommand) => GameFeedback; onSend?: (channel: Channel, text: string) => GameFeedback;
}) {
  const me = room.players.find((player) => player.id === room.meId);
  const alive = me?.status === "alive" && room.game.myRole !== null;
  const liveMafia = alive && isMafia(room.game.myRole);
  const canReadDead = me?.status === "dead";
  const defaultChannel: Channel = liveMafia ? "mafia" : canReadDead ? "dead" : "all";
  const [panel, setPanel] = useState(initialPanel);
  const [channel, setChannel] = useState<Channel>(defaultChannel);
  const [mode, setMode] = useState<NightSelection["kind"]>();
  const [pending, setPending] = useState<NightCommand["kind"]>();
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const selections = alive ? nightSelections(room.game) : [];
  const action = selections.find((item) => item.kind === mode) ?? selections.find((item) => item.chosen) ?? selections[0];
  const targets = action ? actionTargets(action, room.players) : [];
  const locked = room.game.ready;
  const disabled = !onAction || locked || seconds === 0 || Boolean(pending);
  const teamNote = (targetId: string | null) => {
    const names = room.game.mafiaVotes.filter((ballot) => ballot.voterId !== room.meId && ballot.targetId === targetId)
      .map(({ voterId }) => room.players.find((player) => player.id === voterId)?.name ?? "Oyunçu");
    return names.length ? `${names.join(", ")} seçib` : undefined;
  };
  const choiceText = nightChoiceText(selections, room.players);
  const visibleChannel = channel === "mafia" && !liveMafia || channel === "dead" && !canReadDead ? "all" : channel;
  const choiceLabel = (targetId: string | null) => action?.chosen && action.chosenId === targetId ? "Seçildi" : locked ? "–" : "Seç";

  async function submit(command: NightCommand) {
    if (!onAction || disabled || inFlight.current) return;
    inFlight.current = true;
    setPending(command.kind);
    setError(undefined);
    try {
      setError(await onAction(command));
    } catch {
      setError("Seçim qeydə alınmadı. Yenidən cəhd et.");
    } finally {
      inFlight.current = false;
      setPending(undefined);
    }
  }

  if (panel === "hidden") {
    return <GameFrame room={room} seconds={seconds} title="Gecə" variant="hidden">
      <div className={styles.hiddenBody}>
        <h1>Gecə</h1>
        <h2>Ekran gizlədildi</h2>
        <p className={styles.muted}>Geri qayıdanda seçimin saxlanacaq.</p>
      </div>
      <footer className={styles.footer}><Button onClick={() => setPanel("choice")}>Göstər</Button></footer>
    </GameFrame>;
  }

  const chatting = panel === "chat";
  return (
    <GameFrame room={room} seconds={seconds} title={chatting ? "Chat" : "Gecə"} variant={!chatting && action ? "night" : "normal"}
      actions={<>
        <Button tone="secondary" onClick={() => {
          if (!chatting) setChannel(defaultChannel);
          setPanel(chatting ? "choice" : "chat");
        }}>{chatting ? "Geri" : "Chat"}</Button>
        <Button tone="secondary" onClick={() => setPanel("hidden")}>Gizlət</Button>
      </>}>
      {chatting ? (
        <NightChat room={room} channel={visibleChannel} setChannel={setChannel} send={onSend} liveMafia={liveMafia} canReadDead={canReadDead} />
      ) : action ? (
        <div className={styles.nightContent}>
          <div className={styles.questionArea}>
            {selections.length > 1 && <div className={styles.modes} role="group" aria-label="Bu gecənin hərəkəti">
              {selections.map((item) => <Button key={item.kind} tone="secondary" aria-pressed={item === action}
                disabled={disabled} onClick={() => setMode(item.kind)}>{nightModeName(item)}</Button>)}
            </div>}
            <h2 className={styles.question}>{nightQuestion(action)}</h2>
          </div>
          <ul className={styles.targets} aria-label="Gecə seçimləri" tabIndex={0}>
            {targets.map((player) => <ChoiceRow key={player.id} player={player} disabled={disabled} label={choiceLabel(player.id)} note={teamNote(player.id)}
              selected={action.chosen && player.id === action.chosenId}
              onSelect={() => void submit({ phaseId: room.game.phaseId, kind: action.kind, targetId: player.id })} />)}
            <ChoiceRow disabled={disabled} label={choiceLabel(null)} note={teamNote(null)} selected={action.chosen && action.chosenId === null}
              onSelect={() => void submit({ phaseId: room.game.phaseId, kind: action.kind, targetId: null })} />
          </ul>
          <footer className={styles.nightFooter}>
            <p className={styles.selection} role="status">{choiceText ? `Seçimin • ${choiceText}` : "Seçim edilməyib"}</p>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <Button className={styles.ready} disabled={disabled}
              onClick={() => void submit({ phaseId: room.game.phaseId, kind: "ready", targetId: null })}>
              {locked ? "Seçim kilidləndi" : pending ? "Gözlə…" : seconds === 0 ? "Vaxt bitdi" : "Hazıram"}
            </Button>
            <p className={styles.muted}>{locked ? "Digər oyunçular gözlənilir." : "Hazır olana qədər seçimi dəyişə bilərsən."}</p>
          </footer>
        </div>
      ) : (
        <div className={styles.watchBody}>
          <p className={styles.eyebrow}>{alive ? "Gecə" : me?.status === "dead" ? "Ölü oyunçu" : "Oyunu izləyirsən"}</p>
          <p className={styles.muted}>{alive ? "Hazırda seçim açıq deyil." : "Gecə bitəndə nəticəni görəcəksən. Hazırda seçim edə bilməzsən."}</p>
          <div className={styles.infoCard}>
            <h2>Ümumi chat</h2>
            <p>Əvvəlki mesajları oxuya bilərsən. Gecə ümumi chata yazmaq olmur.</p>
          </div>
        </div>
      )}
    </GameFrame>
  );
}
