"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ChatMessage } from "@/shared/types";
import { MESSAGE_MAX_LENGTH } from "../shared/api";
import { PlayerName } from "./player-color";
import { Button } from "./ui";
import styles from "./chat.module.css";

const clock = new Intl.DateTimeFormat("az", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" });

type ChatProps = {
  title?: string;
  messages: readonly ChatMessage[];
  meId: string;
  readNotice?: string;
  onSend?: (text: string) => string | undefined | Promise<string | undefined>;
  // Mərhələ dəyişəndə yarımçıq mesaj itməsin deyə, mətni kənarda saxlamaq olur.
  draft?: string;
  onDraft?: (text: string) => void;
};

export function Chat({ title = "Ümumi chat", messages, meId, readNotice, onSend, draft: savedDraft, onDraft }: ChatProps) {
  const [ownDraft, setOwnDraft] = useState("");
  const draft = savedDraft ?? ownDraft;
  const setDraft = onDraft ?? setOwnDraft;
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const lastMessageId = messages.at(-1)?.id;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!onSend || !text || sending) return;

    setSending(true);
    try {
      const failure = await onSend(text);
      setError(failure);
      if (!failure) setDraft("");
    } catch {
      setError("Mesaj göndərilmədi. Yenidən cəhd et.");
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    if (end.current) end.current.scrollTop = end.current.scrollHeight;
  }, [lastMessageId]);

  return (
    <section className={styles.chat} aria-label={title}>
      <h2 className={styles.heading}>{title}</h2>
      <div className={styles.messages} ref={end} role="log" aria-label="Mesajlar">
        {!messages.length && <p className={styles.muted}>Hələ mesaj yoxdur.</p>}
        {messages.map((message) => (
          <article className={styles.message} key={message.id} data-self={message.playerId === meId}>
            <div>
              <strong>{message.playerId === meId ? "Sən" : <PlayerName id={message.playerId}>{message.name}</PlayerName>}</strong>
              <time dateTime={message.createdAt}>{clock.format(new Date(message.createdAt))}</time>
            </div>
            <p>{message.text}</p>
          </article>
        ))}
      </div>
      {onSend ? (
        <>
          <form className={styles.composer} onSubmit={submit}>
            <input aria-label="Mesaj yaz" placeholder="Mesaj yaz…" value={draft} maxLength={MESSAGE_MAX_LENGTH} required
              readOnly={sending} onChange={(event) => { setDraft(event.target.value); setError(undefined); }} />
            <Button type="submit" disabled={sending || !draft.trim()}>Göndər</Button>
          </form>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {readNotice && <p className={styles.muted}>{readNotice}</p>}
        </>
      ) : <p className={styles.muted}>Bu chata hazırda yaza bilməzsən.</p>}
    </section>
  );
}
