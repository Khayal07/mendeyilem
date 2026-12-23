import { expect, it } from "vitest";
import { MAX_PLAYERS } from "../shared/constants";
import { playerColors } from "./player-colors";

const players = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `p${i}` }));

it("dolu otaqda hər oyunçunun öz rəngi var", () => {
  expect(new Set(playerColors(players(MAX_PLAYERS)).values()).size).toBe(MAX_PLAYERS);
});

it("yeni adam girəndə köhnələrin rəngi dəyişmir", () => {
  const before = playerColors(players(5));
  const after = playerColors(players(6));
  for (const [id, color] of before) expect(after.get(id)).toBe(color);
});
