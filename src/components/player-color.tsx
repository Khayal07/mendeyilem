"use client";

import { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from "react";
import { playerColors } from "../client/player-colors";
import type { PlayerView } from "@/shared/types";
import styles from "./player-color.module.css";

const Colors = createContext<ReadonlyMap<string, string>>(new Map());

export function PlayerColors({ players, children }: { players: readonly PlayerView[]; children: ReactNode }) {
  const ids = players.map(({ id }) => id).join();
  // Siyahı hər sorğuda yenidən gəlir, rənglər isə yalnız oyunçular dəyişəndə.
  const colors = useMemo(() => playerColors(ids.split(",").map((id) => ({ id }))), [ids]);
  return <Colors value={colors}>{children}</Colors>;
}

function useColorStyle(id: string): CSSProperties | undefined {
  const color = useContext(Colors).get(id);
  return color ? { "--player": color } as CSSProperties : undefined;
}

// filled: baxanın özü.
export function PlayerAvatar({ player, filled = false }: { player: Pick<PlayerView, "id" | "name">; filled?: boolean }) {
  return <span className={styles.avatar} data-filled={filled} style={useColorStyle(player.id)} aria-hidden="true">
    {Array.from(player.name)[0]?.toLocaleUpperCase("az")}
  </span>;
}

export function PlayerName({ id, children }: { id: string; children: ReactNode }) {
  return <span className={styles.name} style={useColorStyle(id)}>{children}</span>;
}
