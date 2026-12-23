"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ActiveRoom } from "@/client/game-view";
import type { PlayerView } from "@/shared/types";
import { Button, PlayerRow } from "../ui";
import type { GameFeedback } from "./night-view";
import styles from "./game-menu.module.css";

const OpenMenu = createContext<(() => void) | undefined>(undefined);
export const GameMenuProvider = OpenMenu.Provider;

export function GameMenuButton() {
  const open = useContext(OpenMenu);
  if (!open) return null;
  return <Button tone="secondary" className={styles.menuButton} aria-label="Menyu" onClick={open}>
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  </Button>;
}

const statusText = { alive: "Sağdır", dead: "Ölü", waiting: "İzləyir" };

// Oyun gedərkən: kim oyundadır, otaqdan çıxmaq, hosta əlaqəsi kəsiləni çıxarmaq.
export function GameMenu({ room, onClose, onLeave, onRemove }: {
  room: ActiveRoom; onClose: () => void;
  onLeave?: () => GameFeedback; onRemove?: (playerId: string) => GameFeedback;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [confirm, setConfirm] = useState<"leave" | PlayerView>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const me = room.players.find((player) => player.id === room.meId);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  function ask(next: typeof confirm) {
    setError(undefined);
    setConfirm(next);
  }

  async function run(action: () => GameFeedback) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(undefined);
    try {
      const failure = await action();
      if (failure) setError(failure);
      else setConfirm(undefined);
    } catch {
      setError("Alınmadı. Yenidən cəhd et.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  // Server oyunda yalnız 60 saniyə əlaqəsi olmayanı çıxarmağa icazə verir.
  const removable = (player: PlayerView) => onRemove && me?.isHost && player.id !== me.id
    && player.status === "alive" && !player.online;

  return (
    <dialog ref={dialog} className={styles.menu} aria-labelledby="game-menu-title" onClose={onClose}>
      {confirm ? <>
        <h2 id="game-menu-title">{confirm === "leave" ? "Otaqdan çıxırsan?" : `${confirm.name} çıxarılsın?`}</h2>
        <p className={styles.muted}>{confirm !== "leave" ? "Oyunda ölü sayılacaq. Yenidən girsə, bu oyunu yalnız izləyəcək."
          : me?.status === "alive" ? "Oyunda ölü sayılacaqsan. Yenidən girsən, bu oyunu yalnız izləyəcəksən."
          : "Yenidən girsən, bu oyunu yalnız izləyəcəksən."}</p>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <Button tone="danger" disabled={pending} onClick={() => void run(async () =>
          confirm === "leave" ? onLeave?.() : onRemove?.(confirm.id))}>
          {pending ? "Gözlə…" : confirm === "leave" ? "Otaqdan çıx" : "Çıxar"}
        </Button>
        <Button tone="secondary" disabled={pending} onClick={() => ask(undefined)}>Ləğv et</Button>
      </> : <>
        <h2 id="game-menu-title">Oyunçular</h2>
        <ul className={styles.players}>
          {room.players.map((player) => <PlayerRow key={player.id} player={player} meId={room.meId}
            action={removable(player)
              ? <Button tone="quiet" aria-label={`${player.name} adlı oyunçunu çıxar`} onClick={() => ask(player)}>Çıxar</Button>
              : <span className={styles.muted}>{statusText[player.status]}{player.status !== "dead" && !player.online && " · Oflayn"}</span>} />)}
        </ul>
        <Button onClick={() => dialog.current?.close()}>Oyuna qayıt</Button>
        {onLeave && <Button tone="danger" onClick={() => ask("leave")}>Otaqdan çıx</Button>}
      </>}
    </dialog>
  );
}
