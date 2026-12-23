import type { PlayerView } from "@/shared/types";
import { MAX_PLAYERS } from "@/shared/constants";
import { Button, PlayerRow } from "./ui";
import styles from "./lobby-players.module.css";

export function LobbyPlayers({ players, meId, onSelect }: {
  players: readonly PlayerView[];
  meId: string;
  onSelect?: (player: PlayerView) => void;
}) {
  const list = onSelect ? players.filter((player) => player.id !== meId) : players;

  return (
    <section className={onSelect ? undefined : styles.roster} aria-label="Oyunçular">
      {!onSelect && <div className={styles.heading}><h2>Oyunçular</h2><span>{players.length} / {MAX_PLAYERS}</span></div>}
      <ul className={styles.players}>
        {list.map((player) => <PlayerRow key={player.id} player={player} meId={meId}
          action={onSelect && <Button tone="quiet" className={styles.remove}
            aria-label={`${player.name} adlı oyunçunu çıxar`} onClick={() => onSelect(player)}>Çıxar</Button>} />)}
      </ul>
    </section>
  );
}
