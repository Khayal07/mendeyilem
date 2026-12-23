import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import type { PlayerView } from "@/shared/types";
import styles from "./ui.module.css";

type Tone = "primary" | "secondary" | "danger" | "quiet";

export function Button({ tone = "primary", type = "button", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return <button type={type} className={[styles.button, styles[tone], className].filter(Boolean).join(" ")} {...props} />;
}

export function ButtonLink({ href, children, tone = "primary", className }: { href: string; children: ReactNode; tone?: Tone; className?: string }) {
  return <Link href={href} className={[styles.button, styles[tone], className].filter(Boolean).join(" ")}>{children}</Link>;
}

export function Field({ label, hint, error, id, code, ...props }: InputHTMLAttributes<HTMLInputElement> & {
  id: string; label: string; hint?: string; error?: string; code?: boolean;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input id={id} className={code ? styles.code : undefined} aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? id + "-help" : undefined} {...props} />
      {(error || hint) && <p id={id + "-help"} className={error ? styles.error : styles.hint} role={error ? "alert" : undefined}>{error || hint}</p>}
    </div>
  );
}

export function PlayerRow({ player, meId, action }: { player: PlayerView; meId: string; action?: ReactNode }) {
  const self = player.id === meId;
  const status = [self ? "Sən" : "", player.isHost ? "Host" : "", !player.online ? "Oflayn" : !self && !player.isHost ? "Onlayn" : ""].filter(Boolean).join(" · ");
  return (
    <li className={styles.player}>
      <span className={styles.avatar} data-self={self} aria-hidden="true">{Array.from(player.name)[0]?.toLocaleUpperCase("az")}</span>
      <strong>{player.name}</strong>
      {action ?? <span className={styles.playerStatus} data-host={player.isHost}>{status}</span>}
    </li>
  );
}
