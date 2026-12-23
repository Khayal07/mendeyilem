"use client";

import { useState } from "react";
import { Button } from "./ui";
import styles from "./lobby-invite.module.css";

export function LobbyInvite({ code }: { code: string }) {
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
