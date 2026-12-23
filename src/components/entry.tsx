"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { NAME_MAX_LENGTH } from "@/shared/api";
import { Button, ButtonLink, Field } from "./ui";
import { isRoomCode, normalizeCode } from "@/client/room-code";
import { createRoom, roomErrorMessage } from "@/client/api";
import { saveRoomToken } from "@/client/room-token";
import styles from "./entry.module.css";

export function EntryFrame({ title, description, back = "/", variant = "form", children }: {
  title: string; description?: string; back?: string; variant?: "form" | "rules"; children: ReactNode;
}) {
  return (
    <div className={styles.scene} data-variant={variant}>
      <div className={styles.wrap}>
        <div className={styles.top}><ButtonLink href={back} tone="quiet" className={styles.back}>Geri</ButtonLink></div>
        <div className={styles.sheet}>
          <div className={styles.intro}>
            {variant === "form" && <p className={styles.eyebrow}>Mən Deyiləm</p>}
            <h1>{title}</h1>
            {description && <p className={styles.copy}>{description}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export function NameEntry({ roomCode, initialError, initialName, onJoin }: {
  roomCode?: string; initialError?: string; initialName?: string;
  onJoin?: (name: string) => string | undefined | Promise<string | undefined>;
}) {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState(initialError);
  const [joining, setJoining] = useState(false);
  const joinInFlight = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (joinInFlight.current) return;
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim().replace(/\s+/g, " ").normalize("NFC");
    if (!name) return setError("Adını yaz.");
    joinInFlight.current = true;
    setJoining(true);
    setError(undefined);
    try {
      if (onJoin) {
        setError(await onJoin(name));
      } else {
        const { code, token } = await createRoom({ name });
        saveRoomToken(code, token);
        router.push(`/r/${code}`);
      }
    } catch (error) {
      setError(roomErrorMessage(error));
    } finally {
      joinInFlight.current = false;
      setJoining(false);
    }
  }

  return (
    <EntryFrame title={roomCode ? "Adını yaz" : "Otaq yarat"} back={roomCode ? "/qosul" : "/"}
      description={roomCode ? `${roomCode} kodlu otağa qoşulursan. Oyun başlayıbsa, tamaşaçı olacaqsan.`
        : "Otağı sən idarə edəcəksən. Dostların səni bu adla görəcək."}>
      <form className={styles.form} onSubmit={submit} aria-busy={joining}>
        <Field id={id} name="name" label="Adın" placeholder={roomCode ? "Aysel" : "Kamran"}
          autoComplete="nickname" maxLength={NAME_MAX_LENGTH} required readOnly={joining} error={error} defaultValue={initialName}
          hint="Hesab yaratmağa ehtiyac yoxdur." onChange={() => setError(undefined)} />
        <Button type="submit" disabled={joining}>{joining ? roomCode ? "Qoşuluruq…" : "Otaq yaradılır…" : roomCode ? error ? "Başqa ad yaz" : "Otağa qoşul" : "Otağı yarat"}</Button>
      </form>
    </EntryFrame>
  );
}

export function CodeEntry({ initialError, onCode }: { initialError?: string; onCode?: (code: string) => void }) {
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState(initialError);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entered = normalizeCode(String(new FormData(event.currentTarget).get("code") ?? ""));
    if (!isRoomCode(entered)) return setError("Kodu 5 simvolla yaz. 0, O, 1, I və L istifadə edilmir.");
    if (onCode) onCode(entered);
    else router.push(`/r/${entered}`);
  }

  return (
    <EntryFrame title="Kodla qoşul" description="Dostunun göndərdiyi 5 simvolluq otaq kodunu yaz.">
      <form className={styles.form} onSubmit={submit}>
        <Field id={id} label="Otaq kodu" name="code" code value={code} placeholder="K7R4M"
          onChange={(event) => { setCode(normalizeCode(event.target.value)); setError(undefined); }}
          maxLength={5} autoCapitalize="characters" autoComplete="off" spellCheck={false} required
          error={error} hint="Dəvət linkini açmısansa, kodu yenidən yazmağa ehtiyac yoxdur." />
        <Button type="submit">Davam et</Button>
      </form>
    </EntryFrame>
  );
}
