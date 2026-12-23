"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { PlayerView, RoomView } from "@/shared/types";
import { MIN_PLAYERS } from "@/shared/constants";
import type { LobbyAction, LobbyActionResult } from "@/client/lobby-actions";
import { Chat } from "./chat";
import { LobbyInvite } from "./lobby-invite";
import { LobbyPlayers } from "./lobby-players";
import { LobbySettings } from "./lobby-settings";
import { PlayerColors } from "./player-color";
import { Button, ButtonLink } from "./ui";
import styles from "./lobby.module.css";

export type LobbyPanel = "players" | "settings" | "chat" | "invite" | "manage" | "menu";

const panels: Record<LobbyPanel, string> = {
  players: "Lobbi", settings: "Ayarlar", chat: "Lobbi", invite: "Otaq kodu", manage: "Oyunçular", menu: "Menyu",
};

function Toolbar({ panel, open }: { panel: "players" | "chat"; open: (panel: LobbyPanel) => void }) {
  return (
    <nav className={styles.tabs} aria-label="Lobbi bölmələri">
      <Button tone="secondary" aria-current={panel === "players" ? "page" : undefined} onClick={() => open("players")}>Oyunçular</Button>
      <Button tone="secondary" aria-current={panel === "chat" ? "page" : undefined} onClick={() => open("chat")}>Ümumi chat</Button>
    </nav>
  );
}

export function Lobby({
  room, initialPanel = "players", startBlockedReason, onAction, onLeave,
}: {
  room: RoomView;
  initialPanel?: LobbyPanel;
  startBlockedReason?: string;
  onAction: (action: LobbyAction) => LobbyActionResult | Promise<LobbyActionResult>;
  onLeave: () => void | string | Promise<void | string>;
}) {
  const [panel, setPanel] = useState(initialPanel);
  const [confirm, setConfirm] = useState<"leave" | PlayerView>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<LobbyAction["kind"] | "leave" | null>(null);
  const actionInFlight = useRef(false);
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const afterNavigation = useRef(false);
  const me = room.players.find((player) => player.id === room.meId);
  const host = Boolean(me?.isHost && room.game === null);
  const online = room.players.filter((player) => player.online).length;
  const view = !host && (panel === "settings" || panel === "manage") ? "players" : panel;

  useEffect(() => {
    if (afterNavigation.current) {
      heading.current?.focus();
      afterNavigation.current = false;
    }
  }, [view, confirm]);

  function open(next: LobbyPanel) {
    afterNavigation.current = true;
    setPanel(next);
    setConfirm(undefined);
    setNotice("");
    setError("");
  }

  async function runAction(action: LobbyAction): Promise<LobbyActionResult> {
    if (actionInFlight.current) return { error: "Əvvəlki əməliyyatın bitməsini gözlə." };
    actionInFlight.current = true;
    setPending(action.kind);
    setError("");
    setNotice("");
    try {
      return await onAction(action);
    } catch {
      return { error: "Əməliyyat alınmadı. Yenidən cəhd et." };
    } finally {
      actionInFlight.current = false;
      setPending(null);
    }
  }

  async function leaveRoom() {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setPending("leave");
    setError("");
    setNotice("");
    try {
      const failure = await onLeave();
      if (failure) setError(failure);
      else open("players");
    } catch {
      setError("Otaqdan çıxmaq alınmadı. Yenidən cəhd et.");
    } finally {
      actionInFlight.current = false;
      setPending(null);
    }
  }

  async function remove(player: PlayerView) {
    const result = await runAction({ kind: "remove", playerId: player.id });
    if (!result.error) open("manage");
    setError(result.error ?? "");
    setNotice(result.notice ?? "");
  }

  async function saveSettings(settings: RoomView["settings"]) {
    const { error } = await runAction({ kind: "settings", settings });
    if (error) setError(error);
    else open("players");
  }

  const root = view === "players" || view === "chat";
  const short = view === "players" && host && online < MIN_PLAYERS;
  const title = confirm === "leave" ? "Otaqdan çıxırsan?" : confirm ? `${confirm.name} otaqdan çıxarılsın?` : panels[view];
  const canSend = room.game === null && room.canWriteTo.includes("all");
  const chat = <Chat meId={room.meId} messages={room.game === null ? room.messages.filter(({ channel }) => channel === "all") : []}
    readNotice="Bu söhbəti hamı oxuya bilər."
    onSend={canSend ? async (text) => (await runAction({ kind: "send", text })).error : undefined} />;

  return (
    <PlayerColors players={room.players}><section className={styles.lobby} aria-labelledby={titleId} data-panel={confirm ? "confirm" : view}
      data-short={short} data-host={host}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.topline}>
            {root && !confirm && <p className={styles.meta}>{view === "chat" || short
              ? `${room.code}　 /　 ${online} onlayn` : `${online} nəfər onlayn`}</p>}
            <Button tone="quiet" className={styles.headerButton} disabled={pending !== null}
              onClick={() => !host && view === "players" && !confirm ? setConfirm("leave") : open(confirm ? view : root ? "menu" : "players")}>
              {root && !confirm ? !host && view === "players" ? "Çıx" : "Menyu" : "Geri"}
            </Button>
          </div>
          <div className={styles.titleRow}>
            {view === "invite" && <p className={styles.eyebrow}>Dostlarını çağır</p>}
            <h1 id={titleId} ref={heading} tabIndex={-1}>{title}</h1>
            {root && !confirm && <code>{room.code}</code>}
          </div>
        </header>

        {confirm ? (
          <div className={styles.narrow}>
            <p className={styles.muted}>{confirm === "leave" ? "Lobbidən ayrılacaqsan." : `${confirm.name} otaqdan çıxarılacaq.`}</p>
            <Button tone="danger" disabled={pending !== null} onClick={() => confirm === "leave" ? void leaveRoom() : void remove(confirm)}>{pending === "leave" ? "Çıxılır…" : pending === "remove" ? "Çıxarılır…" : confirm === "leave" ? "Otaqdan çıx" : "Çıxar"}</Button>
            <Button tone="secondary" disabled={pending !== null} onClick={() => open(view)}>Ləğv et</Button>
          </div>
        ) : root ? (
          <>
            <div className={styles.subbar}>
              <Toolbar panel={view} open={open} />
              {view === "players" && <div className={styles.inviteBar}>
                <code>{room.code}</code>
                <Button className={styles.inviteButton} tone="secondary" onClick={() => open("invite")}>Dəvət et</Button>
              </div>}
            </div>
            {short && <div className={styles.shortNotice}>
              <strong>{online === MIN_PLAYERS - 1 ? "Bir nəfər çatmır" : "Oyunçu sayı azdır"}</strong>
              <p>{startBlockedReason}</p>
            </div>}
            {view === "chat" ? <div className={styles.chatOnly}>{chat}</div> : (
              <div className={styles.lobbyGrid}>
                <LobbyPlayers players={room.players} meId={room.meId} />
                <div className={styles.desktopChat}>{chat}</div>
              </div>
            )}
            {view === "players" && <footer className={styles.footer}>
              {host ? (
                <>
                  <div className={styles.hostActions}>
                    <Button tone="secondary" onClick={() => open("settings")}>Ayarlar</Button>
                    <Button tone="secondary" onClick={() => open("manage")}>İdarə et</Button>
                  </div>
                  {short && <Button className={styles.shortInvite} tone="secondary" onClick={() => open("invite")}>Dəvət et</Button>}
                  <Button disabled={Boolean(startBlockedReason) || pending !== null} onClick={async () => {
                    const result = await runAction({ kind: "start" });
                    setError(result.error ?? "");
                    setNotice(result.notice ?? "");
                  }}>{pending === "start" ? "Gözlə…" : "Başla"}</Button>
                  {startBlockedReason && !short && <p className={styles.muted}>{startBlockedReason}</p>}
                </>
              ) : <>
                <p className={styles.muted}>Oyun hostun qərarı ilə başlayacaq.</p>
                <Button tone="secondary" onClick={() => setConfirm("leave")}>Otaqdan çıx</Button>
              </>}
            </footer>}
          </>
        ) : (
          <div className={styles.narrow}>
            {view === "settings" && <LobbySettings settings={room.settings} pending={pending === "settings"} onSave={saveSettings} />}
            {view === "invite" && <LobbyInvite code={room.code} />}
            {view === "manage" && <>
              <p className={styles.muted}>Oyun başlamazdan əvvəl istənilən digər iştirakçını otaqdan çıxara bilərsən.</p>
              <LobbyPlayers players={room.players} meId={room.meId} onSelect={setConfirm} />
              <Button tone="secondary" onClick={() => open("players")}>Lobbiyə qayıt</Button>
            </>}
            {view === "menu" && <>
              <p className={styles.eyebrow}>Otaq　/　{room.code}</p>
              {([
                ...(host ? [["settings", "Oyun ayarları", "Aç"], ["manage", "Oyunçular", "İdarə et"]] : []),
                ["invite", "Dəvət", "Paylaş"], ["chat", "Ümumi chat", "Aç"],
              ] as Array<[LobbyPanel, string, string]>).map(([key, text, action]) => (
                <Button className={styles.menuRow} key={key} tone="secondary" onClick={() => open(key)}>{text}<span>{action}</span></Button>
              ))}
              <ButtonLink className={styles.menuRow} href="/qaydalar" tone="secondary">Qaydalar<span>Aç</span></ButtonLink>
              <Button className={styles.returnButton} tone="secondary" onClick={() => open("players")}>Lobbiyə qayıt</Button>
              <Button tone="danger" onClick={() => setConfirm("leave")}>Otaqdan çıx</Button>
            </>}
          </div>
        )}
        <p className={styles.notice} role="status">{notice}</p>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
    </section></PlayerColors>
  );
}
