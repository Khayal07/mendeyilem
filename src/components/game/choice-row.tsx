import type { PlayerView } from "@/shared/types";
import { PlayerAvatar } from "../player-color";
import styles from "./game.module.css";

export function ChoiceRow({ player, selected, disabled, label, note, onSelect }: {
  player?: PlayerView; selected: boolean; disabled: boolean; label: string; note?: string; onSelect: () => void;
}) {
  return <li>
    <button type="button" className={styles.target} aria-pressed={selected} disabled={disabled} onClick={onSelect}>
      {player ? <PlayerAvatar player={player} /> : <span className={styles.initial} aria-hidden="true">–</span>}
      <span className={styles.targetName}>
        <strong>{player?.name ?? "Heç kim"}</strong>
        {note && <small>{note}</small>}
      </span>
      <span className={styles.targetState}>{label}</span>
    </button>
  </li>;
}
