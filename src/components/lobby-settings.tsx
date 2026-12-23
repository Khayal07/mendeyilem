"use client";

import { useState } from "react";
import type { RoomSettings } from "@/shared/types";
import { Button } from "./ui";
import styles from "./lobby-settings.module.css";

export function LobbySettings({ settings, pending = false, onSave }: {
  settings: RoomSettings; pending?: boolean; onSave: (settings: RoomSettings) => void;
}) {
  const [edited, setDraft] = useState<RoomSettings>();
  const draft = edited ?? settings;
  const roleNames = { doctor: "Həkim", don: "Don", mistress: "Məşuqə", maniac: "Manyak" } as const;

  return (
    <form className={styles.options} aria-busy={pending} onSubmit={(event) => { event.preventDefault(); if (!pending) onSave(draft); }}>
      <fieldset className={styles.settingGroup} disabled={pending}>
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
          <select disabled={pending} value={draft.revealRoleOnDeath ? "yes" : "no"}
            onChange={(event) => setDraft({ ...draft, revealRoleOnDeath: event.target.value === "yes" })}>
            <option value="yes">Hə</option><option value="no">Yox</option>
          </select>
        </label>
        <label className={styles.option}>
          <span>Mafiya sayı</span>
          <select disabled={pending} value={draft.mafiaCount} onChange={(event) => {
            const value = event.target.value;
            setDraft({ ...draft, mafiaCount: value === "auto" ? value : Number(value) as 1 | 2 | 3 | 4 });
          }}>
            <option value="auto">Avtomatik</option>
            {[1, 2, 3, 4].map((count) => <option key={count} value={count}>{count}</option>)}
          </select>
        </label>
        {draft.mafiaCount !== "auto" && <p className={styles.muted}>Mafiya sayı onlayn oyunçuların üçdə birindən az olmalıdır.</p>}
        <label className={styles.option}>
          <span>Səsvermə vaxtı</span>
          <select disabled={pending} value={draft.votingSeconds} onChange={(event) => setDraft({
            ...draft, votingSeconds: Number(event.target.value) as 60 | 120 | 180,
          })}>
            {[60, 120, 180].map((seconds) => <option key={seconds} value={seconds}>{seconds / 60} dəqiqə</option>)}
          </select>
        </label>
        <p className={styles.muted}>Əvvəl 30 saniyə müzakirə olur. Hamı səs verəndə səsvermə vaxtından tez bitir.</p>
      </div>
      <fieldset className={styles.settingGroup} disabled={pending}>
        <legend>Xüsusi rollar</legend>
        <div className={styles.roles}>
          {(Object.keys(roleNames) as Array<keyof typeof roleNames>).map((role) => (
            <label className={styles.role} key={role}>
              <input type="checkbox" checked={draft.roles[role]} onChange={(event) => setDraft({
                ...draft, roles: { ...draft.roles, [role]: event.target.checked },
              })} /> <span>{roleNames[role]} · {draft.roles[role] ? "Açıq" : "Bağlı"}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className={styles.muted}>Oyun başlayanda ayarlar kilidlənir.</p>
      <Button type="submit" disabled={pending}>{pending ? "Saxlanılır…" : "Yadda saxla"}</Button>
    </form>
  );
}
