"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink, Field } from "./ui";
import { isRoomCode, newRoomCode, normalizeCode, saveLocalRoom } from "@/client/fixtures/local-room";
import { DEMO_CODE, makeLocalRoom } from "@/client/fixtures/rooms";
import styles from "./entry.module.css";

export function EntryFrame({ title, description, back = "/", children }: {
  title: string; description?: string; back?: string; children: ReactNode;
}) {
  return (
    <div className={styles.scene}>
      <div className={styles.wrap}>
        <div className={styles.top}><ButtonLink href={back} tone="quiet">Geri</ButtonLink></div>
        <div className={styles.sheet}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}>Mən Deyiləm</p>
            <h1>{title}</h1>
            {description && <p className={styles.copy}>{description}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export function NameEntry({ roomCode, initialError, onJoin }: {
  roomCode?: string; initialError?: string; onJoin?: (name: string) => string | undefined;
}) {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState(initialError);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim().replace(/\s+/g, " ").normalize("NFC");
    if (!name) return setError("Adını yaz.");
    if (onJoin) return setError(onJoin(name));
    const code = newRoomCode(DEMO_CODE);
    if (!saveLocalRoom(makeLocalRoom(code, name))) return setError("Otağı saxlamaq üçün brauzerin lokal yaddaşını aktiv et.");
    router.push(`/r/${code}`);
  }

  return (
    <EntryFrame title={roomCode ? "Adını yaz" : "Otaq yarat"} back={roomCode ? "/qosul" : "/"}
      description={roomCode ? `${roomCode} kodlu otağa qoşulursan. Oyun başlayıbsa, tamaşaçı olacaqsan.`
        : "Otağı sən idarə edəcəksən. Dostların səni bu adla görəcək."}>
      <form className={styles.form} onSubmit={submit}>
        <Field id={id} name="name" label="Adın" placeholder={roomCode ? "Aysel" : "Kamran"}
          autoComplete="nickname" maxLength={32} required error={error}
          hint="Hesab yaratmağa ehtiyac yoxdur." onChange={() => setError(undefined)} />
        <Button type="submit">{roomCode ? "Otağa qoşul" : "Otağı yarat"}</Button>
      </form>
    </EntryFrame>
  );
}

export function CodeEntry({ initialError }: { initialError?: string }) {
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState(initialError);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entered = normalizeCode(String(new FormData(event.currentTarget).get("code") ?? ""));
    if (!isRoomCode(entered)) return setError("Kodu 5 simvolla yaz. 0, O, 1, I və L istifadə edilmir.");
    router.push(`/r/${entered}`);
  }

  return (
    <EntryFrame title="Kodla qoşul" description="Dostunun göndərdiyi 5 simvolluq otaq kodunu yaz.">
      <form className={styles.form} onSubmit={submit}>
        <Field id={id} label="Otaq kodu" name="code" code value={code} placeholder={DEMO_CODE}
          onChange={(event) => { setCode(normalizeCode(event.target.value)); setError(undefined); }}
          maxLength={5} autoCapitalize="characters" autoComplete="off" spellCheck={false} required
          error={error} hint="Dəvət linkini açmısansa, kodu yenidən yazmağa ehtiyac yoxdur." />
        <Button type="submit">Davam et</Button>
      </form>
    </EntryFrame>
  );
}
