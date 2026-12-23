import type { ActiveRoom } from "@/client/game-view";
import { PlayerName } from "../player-color";
import styles from "./day.module.css";

export function PublicBallots({ room }: { room: ActiveRoom }) {
  const names = new Map(room.players.map(({ id, name }) => [id, name]));

  if (!room.game.votes.length) return <p className={styles.muted}>Hələ heç kim səs verməyib.</p>;
  return (
    <table className={styles.ballots} aria-label="Açıq səslər">
      <thead><tr><th scope="col">Oyunçu</th><th scope="col">Seçim</th></tr></thead>
      <tbody>
        {room.game.votes.map(({ voterId, targetId }) => (
          <tr key={voterId}>
            <th scope="row"><PlayerName id={voterId}>{names.get(voterId) ?? "Oyunçu"}</PlayerName></th>
            <td>{targetId === null ? "Heç kim" : <PlayerName id={targetId}>{names.get(targetId) ?? "Oyunçu"}</PlayerName>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
