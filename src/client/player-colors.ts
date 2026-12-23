import type { PlayerView } from "@/shared/types";

// Bir-birindən ən çox fərqlənən 20 rəng (otaqda ən çoxu 20 nəfər olur). Hamısı tünd fonda oxunur.
export const PLAYER_COLORS = [
  "#70dbfe", "#e175d9", "#3aad41", "#588cff", "#79ff9c", "#de6c4d", "#5b9fa6", "#a69239", "#dea5b5", "#a9c719",
  "#70cda2", "#acaffc", "#a186b2", "#f6e12b", "#05b2f3", "#fe6c93", "#34feed", "#c0ba85", "#e38f23", "#ccec9b",
] as const;

// Rəng giriş sırasından gəlir, rolla əlaqəsi yoxdur. Oyun vaxtı sıra dəyişmir, ona görə rəng də qalır.
export function playerColors(players: readonly Pick<PlayerView, "id">[]): ReadonlyMap<string, string> {
  return new Map(players.map(({ id }, index) => [id, PLAYER_COLORS[index % PLAYER_COLORS.length]]));
}
