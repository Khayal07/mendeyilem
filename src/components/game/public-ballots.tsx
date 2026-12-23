import type { ActiveRoom } from "@/client/game-view";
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
            <th scope="row">{names.get(voterId) ?? "Oyunçu"}</th>
            <td>{targetId === null ? "Heç kim" : names.get(targetId) ?? "Oyunçu"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
