"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { ChatMessage, PlayerView, RoomSettings, RoomView } from "@/shared/types";
import { MAX_PLAYERS, MIN_PLAYERS } from "@/shared/constants";
import { Button, ButtonLink, PlayerRow } from "./ui";
import styles from "./lobby.module.css";

export type LobbyPanel = "players" | "settings" | "chat" | "invite" | "manage" | "menu";

const panels: Record<LobbyPanel, string> = {
  players: "Lobbi", settings: "Ayarlar", chat: "Lobbi", invite: "Otaq kodu", manage: "Oyunçular", menu: "Menyu",
};

const clock = new Intl.DateTimeFormat("az", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" });

function Chat({ room, onSend }: { room: RoomView; onSend: (text: string) => string | undefined }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const end = useRef<HTMLDivElement>(null);
  const messages = room.messages.filter((message) => message.channel === "all");
  const writable = room.canWriteTo.includes("all");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim()) return;
    const failure = onSend(draft);
    setError(failure);
    if (!failure) setDraft("");
  }

  useEffect(() => {
    if (end.current) end.current.scrollTop = end.current.scrollHeight;
  }, [room.messages]);

  return (
    <section className={styles.chat} aria-label="Ümumi chat">
      <h2 className={styles.desktopHeading}>Ümumi chat</h2>
      <div className={styles.messages} ref={end} role="log" aria-label="Mesajlar">
        {!messages.length && <p className={styles.muted}>Hələ mesaj yoxdur.</p>}
        {messages.map((message) => (
          <article className={styles.message} key={message.id} data-self={message.playerId === room.meId}>
            <div><strong>{message.playerId === room.meId ? "Sən" : message.name}</strong>
              <time dateTime={message.createdAt}>{clock.format(new Date(message.createdAt))}</time>
            </div>
            <p>{message.text}</p>
          </article>
        ))}
      </div>
      {writable ? (
        <>
          <form className={styles.composer} onSubmit={submit}>
            <input aria-label="Mesaj yaz" placeholder="Mesaj yaz…" value={draft} maxLength={500} required
              onChange={(event) => { setDraft(event.target.value); setError(undefined); }} />
            <Button type="submit" disabled={!draft.trim()}>Göndər</Button>
          </form>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <p className={styles.muted}>Bu söhbəti hamı oxuya bilər.</p>
        </>
      ) : <p className={styles.muted}>Bu chata hazırda yaza bilməzsən.</p>}
    </section>
  );
}

function RoomOptions({ settings, onSave }: { settings: RoomSettings; onSave: (settings: RoomSettings) => void }) {
  const [draft, setDraft] = useState(settings);
  const roleNames = { doctor: "Həkim", don: "Don", mistress: "Məşuqə", maniac: "Manyak" } as const;

  return (
    <form className={styles.options} onSubmit={(event) => { event.preventDefault(); onSave(draft); }}>
      <fieldset className={styles.settingGroup}>
        <legend>Oyun rejimi</legend>
        <div className={styles.segment}>
          {([["online", "Onlayn"], ["in_person", "Eyni otaqda"]] as const).map(([mode, title]) => (
            <label key={mode}>
              <input type="radio" name="mode" value={mode} checked={draft.mode === mode}
                onChange={() => setDraft({ ...draft, mode })} />
              <span>{title}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className={styles.settingGroup}>
        <label className={styles.option}>
          <span>Ölənin rolu açılsın</span>
          <select value={draft.revealRoleOnDeath ? "yes" : "no"}
            onChange={(event) => setDraft({ ...draft, revealRoleOnDeath: event.target.value === "yes" })}>
            <option value="yes">Hə</option><option value="no">Yox</option>
          </select>
        </label>
        <label className={styles.option}>
          <span>Mafiya sayı</span>
          <select value={draft.mafiaCount} onChange={(event) => {
            const value = event.target.value;
            setDraft({ ...draft, mafiaCount: value === "auto" ? value : Number(value) as 1 | 2 | 3 | 4 });
          }}>
            <option value="auto">Avtomatik</option>
            {[1, 2, 3, 4].map((count) => <option key={count} value={count}>{count}</option>)}
          </select>
        </label>
        {draft.mafiaCount !== "auto" && <p className={styles.muted}>Mafiya sayı onlayn oyunçuların üçdə birindən az olmalıdır.</p>}
        <label className={styles.option}>
          <span>Müzakirə vaxtı</span>
          <select value={draft.discussionSeconds} onChange={(event) => setDraft({
            ...draft, discussionSeconds: Number(event.target.value) as 120 | 180 | 300,
          })}>
            {[120, 180, 300].map((seconds) => <option key={seconds} value={seconds}>{seconds / 60} dəqiqə</option>)}
          </select>
        </label>
      </div>
      <fieldset className={styles.settingGroup}>
        <legend>Xüsusi rollar</legend>
        <div className={styles.roles}>
          {(Object.keys(roleNames) as Array<keyof typeof roleNames>).map((role) => (
            <label className={styles.role} key={role}>
              <input type="checkbox" checked={draft.roles[role]} onChange={(event) => setDraft({
                ...draft, roles: { ...draft.roles, [role]: event.target.checked },
              })} /> {roleNames[role]}
            </label>
          ))}
        </div>
      </fieldset>
      <p className={styles.muted}>Oyun başlayanda ayarlar kilidlənir.</p>
      <Button type="submit">Yadda saxla</Button>
    </form>
  );
}

function Invite({ code }: { code: string }) {
  const [notice, setNotice] = useState("");
  const [showLink, setShowLink] = useState(false);
  const url = () => new URL(`/r/${code}`, window.location.origin).href;

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: "Mən Deyiləm", url: url() });
      else {
        await navigator.clipboard.writeText(url());
        setNotice("Dəvət linki kopyalandı.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setShowLink(true);
      setNotice("Dəvət linkini aşağıdan kopyala.");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setNotice("Otaq kodu kopyalandı.");
    } catch {
      setNotice(`Otaq kodu: ${code}`);
    }
  }

  return (
    <div className={styles.invite}>
      <div className={styles.codeTiles} aria-label={code}>
        {Array.from(code).map((character, index) => <span key={index} aria-hidden="true">{character}</span>)}
      </div>
      <p className={styles.muted}>Bu kodu və ya dəvət linkini oynayacağın dostlara göndər.</p>
      <div className={styles.inviteActions}>
        <Button onClick={share}>Linki paylaş</Button>
        <Button tone="secondary" onClick={copy}>Kodu kopyala</Button>
      </div>
      {showLink && <input className={styles.shareLink} aria-label="Dəvət linki" readOnly
        value={url()} onFocus={(event) => event.currentTarget.select()} />}
      <p className={styles.notice} role="status">{notice}</p>
    </div>
  );
}

function Toolbar({ room, panel, open }: { room: RoomView; panel: "players" | "chat"; open: (panel: LobbyPanel) => void }) {
  return (
    <nav className={styles.tabs} aria-label="Lobbi bölmələri">
      <Button tone={panel === "players" ? "primary" : "secondary"} aria-current={panel === "players" ? "page" : undefined} onClick={() => open("players")}>Oyunçular ({room.players.length})</Button>
      <Button tone={panel === "chat" ? "primary" : "secondary"} aria-current={panel === "chat" ? "page" : undefined} onClick={() => open("chat")}>Ümumi chat</Button>
    </nav>
  );
}

export function Lobby({
  room, initialPanel = "players", onChange, onLeave,
}: { room: RoomView; initialPanel?: LobbyPanel; onChange: (room: RoomView) => void; onLeave: () => void }) {
  const [panel, setPanel] = useState(initialPanel);
  const [confirm, setConfirm] = useState<"leave" | PlayerView>();
  const [notice, setNotice] = useState("");
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const afterNavigation = useRef(false);
  const me = room.players.find((player) => player.id === room.meId);
  const host = Boolean(me?.isHost && room.game === null);
  const online = room.players.filter((player) => player.online).length;
  const view = !host && (panel === "settings" || panel === "manage") ? "players" : panel;
  const canStart = online >= MIN_PLAYERS && (room.settings.mafiaCount === "auto" || room.settings.mafiaCount * 3 < online);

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
  }

  function send(text: string) {
    if (!room.canWriteTo.includes("all") || !me) return "Bu chata hazırda yaza bilməzsən.";
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 500) return "Mesaj 1–500 simvol olmalıdır.";
    const now = Date.now();
    const sentRecently = room.messages.some((message) => {
      const age = now - Date.parse(message.createdAt);
      return message.playerId === me.id && age >= 0 && age < 1000;
    });
    if (sentRecently) {
      return "Bir saniyə gözlə və yenidən göndər.";
    }
    const message: ChatMessage = {
      id: Math.max(0, ...room.messages.map((message) => message.id)) + 1,
      channel: "all", playerId: me.id, name: me.name, text: trimmed, createdAt: new Date(now).toISOString(),
    };
    onChange({ ...room, messages: [...room.messages, message].slice(-100), serverTime: message.createdAt });
  }

  function remove(player: PlayerView) {
    if (!host || player.id === room.meId) return;
    onChange({ ...room, players: room.players.filter(({ id }) => id !== player.id) });
    open("manage");
    setNotice(`${player.name} otaqdan çıxarıldı.`);
  }

  const root = view === "players" || view === "chat";
  const title = confirm === "leave" ? "Otaqdan çıxırsan?" : confirm ? `${confirm.name} otaqdan çıxarılsın?` : panels[view];
  const chat = <Chat room={room} onSend={send} />;
  const rows = <ul className={styles.players}>{room.players.map((player) => <PlayerRow key={player.id} player={player} meId={room.meId} />)}</ul>;

  return (
    <section className={styles.lobby} aria-labelledby={titleId}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.topline}>
            <p className={styles.meta}>{root ? `${online} nəfər onlayn` : `Otaq / ${room.code}`}</p>
            <Button tone="quiet" onClick={() => open(confirm ? view : root ? "menu" : "players")}>{root && !confirm ? "Menyu" : "Geri"}</Button>
          </div>
          <div className={styles.titleRow}>
            <h1 id={titleId} ref={heading} tabIndex={-1}>{title}</h1>
            {root && !confirm && <code>{room.code}</code>}
          </div>
        </header>

        {confirm ? (
          <div className={styles.narrow}>
            <p className={styles.muted}>{confirm === "leave" ? "Lobbidən ayrılacaqsan." : `${confirm.name} otaqdan çıxarılacaq.`}</p>
            <Button tone="danger" onClick={() => confirm === "leave" ? onLeave() : remove(confirm)}>{confirm === "leave" ? "Otaqdan çıx" : "Çıxar"}</Button>
            <Button tone="secondary" onClick={() => open(view)}>Ləğv et</Button>
          </div>
        ) : root ? (
          <>
            <div className={styles.subbar}>
              <Toolbar room={room} panel={view} open={open} />
              <Button className={styles.inviteButton} tone="secondary" onClick={() => open("invite")}>Dəvət et</Button>
            </div>
            {view === "chat" ? <div className={styles.chatOnly}>{chat}</div> : (
              <div className={styles.lobbyGrid}>
                <section className={styles.roster} aria-label="Oyunçular">
                  <div className={styles.desktopHeading}><h2>Oyunçular</h2><span>{room.players.length} / {MAX_PLAYERS}</span></div>
                  {rows}
                </section>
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
                  <Button disabled={!canStart} onClick={() => setNotice("Oyun başlamağa hazırdır. Bu önizləmə lobbiyə qədər davam edir.")}>Başla</Button>
                  {!canStart && <p className={styles.muted}>{online < MIN_PLAYERS
                    ? "Başlamaq üçün ən azı 5 nəfər onlayn olmalıdır. 7 və daha çox tövsiyə edilir."
                    : "Mafiya sayı onlayn oyunçuların üçdə birindən az olmalıdır."}</p>}
                </>
              ) : <>
                <p className={styles.muted}>Oyun aparıcının qərarı ilə başlayacaq.</p>
                <Button tone="secondary" onClick={() => setConfirm("leave")}>Otaqdan çıx</Button>
              </>}
            </footer>}
          </>
        ) : (
          <div className={styles.narrow}>
            {view === "settings" && <RoomOptions settings={room.settings} onSave={(settings) => { onChange({ ...room, settings }); open("players"); }} />}
            {view === "invite" && <Invite code={room.code} />}
            {view === "manage" && <>
              <p className={styles.muted}>Oyun başlamazdan əvvəl istənilən digər iştirakçını otaqdan çıxara bilərsən.</p>
              <ul className={styles.players}>
                {room.players.filter((player) => player.id !== room.meId).map((player) => (
                  <PlayerRow key={player.id} player={player} meId={room.meId}
                    action={<Button tone="danger" aria-label={`${player.name} adlı oyunçunu çıxar`} onClick={() => setConfirm(player)}>Çıxar</Button>} />
                ))}
              </ul>
              <Button tone="secondary" onClick={() => open("players")}>Lobbiyə qayıt</Button>
            </>}
            {view === "menu" && <>
              {([
                ["players", "Lobbiyə qayıt"], ["invite", "Dəvət et"], ["chat", "Ümumi chat"],
                ...(host ? [["settings", "Ayarlar"], ["manage", "Oyunçuları idarə et"]] : []),
              ] as Array<[LobbyPanel, string]>).map(([key, text]) => <Button key={key} tone="secondary" onClick={() => open(key)}>{text}</Button>)}
              <ButtonLink href="/qaydalar" tone="secondary">Qaydalar</ButtonLink>
              <Button tone="danger" onClick={() => setConfirm("leave")}>Otaqdan çıx</Button>
            </>}
          </div>
        )}
        <p className={styles.notice} role="status">{notice}</p>
      </div>
    </section>
  );
}
