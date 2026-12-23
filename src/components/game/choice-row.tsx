import type { PlayerView } from "@/shared/types";
import styles from "./game.module.css";

export function ChoiceRow({ player, selected, disabled, label, onSelect }: {
  player?: PlayerView; selected: boolean; disabled: boolean; label: string; onSelect: () => void;
}) {
  const name = player?.name ?? "Heç kim";
  return <li>
    <button type="button" className={styles.target} aria-pressed={selected} disabled={disabled} onClick={onSelect}>
      <span className={styles.initial} aria-hidden="true">{player ? Array.from(name)[0]?.toLocaleUpperCase("az") : "–"}</span>
      <strong>{name}</strong>
      <span className={styles.targetState}>{label}</span>
    </button>
  </li>;
}
