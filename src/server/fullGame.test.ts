import { expect, test } from "vitest";
import type { Role, RoomSettings, RoomView } from "../shared/types";
import {
  type Me, act, advance, expire, gameRow, join, leave, OK, phaseOf, players, restart, setSettings,
  start, useTestApi, view,
} from "./testApi";

useTestApi();

const isMafia = (role?: Role | null) => role === "mafia" || role === "don";

// Baxanın nə görməli olduğu bazadakı əsl vəziyyətdən, buildRoomView-dan asılı olmadan hesablanır.
async function expectNoLeak(all: Me[], settings: RoomSettings): Promise<RoomView[]> {
  const { state } = await gameRow(all[0].code);
  const real = new Map(state.players.map((p) => [p.id, p]));
  const views = await Promise.all(all.map((me) => view(me)));
  views.forEach((seen, i) => {
    const id = all[i].playerId;
    const me = real.get(id);
    const finished = state.phase === "finished";
    const liveMafia = me?.alive === true && isMafia(me.role);
    const mayKnow = (other: string) => {
      const p = real.get(other);
      return p !== undefined && (other === id || finished
        || (!p.alive && settings.revealRoleOnDeath) || (liveMafia && isMafia(p.role)));
    };
    for (const p of seen.players) {
      expect(p.role).toBe(mayKnow(p.id) ? real.get(p.id)!.role : null);
    }
    const game = seen.game!;
    expect(game.myRole).toBe(me?.role ?? null);
    for (const e of game.events) {
      if ("role" in e) expect(e.role).toBe(mayKnow(e.playerId) ? real.get(e.playerId)!.role : null);
      if (e.type === "commissar_result") expect(me?.role).toBe("commissar");
      if (e.type === "blocked") expect(Object.keys(e).sort()).toEqual(["id", "round", "type"]);
    }
    if (!liveMafia) expect(game.mafiaVotes).toEqual([]);
    if (!me?.alive) expect(game.actions).toEqual([]);
  });
  return views;
}

const random = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

test.each([true, false])("7 oyunçu ilə bütöv oyun, sonra ikincisi (ölənin rolu açılır: %s)", async (reveal) => {
  const all = await players(7);
  const [host] = all;
  const settings: RoomSettings = {
    ...(await view(host)).settings, revealRoleOnDeath: reveal, votingSeconds: 60,
  };
  expect(await setSettings(host, settings)).toEqual(OK);

  for (const isFirst of [true, false]) {
    expect(await start(host)).toEqual(OK);
    const watchers = isFirst ? [...all, await join(host.code, "Tamaşaçı")] : all;
    const phases: string[] = [];

    while (await phaseOf(host.code) !== "finished") {
      expect(phases.length, "oyun bitmir").toBeLessThan(150);
      const views = await expectNoLeak(watchers, settings);
      const { phase, phaseId } = views[0].game!;
      phases.push(phase);

      // Komissarın iki seçimi var, biri təsadüfi götürülür.
      const chosen = all.flatMap((me, i) => {
        const { actions } = views[i].game!;
        if (actions.length === 0) return [];
        const { kind, targetIds } = random(actions);
        return [{ me, body: { phaseId, kind, targetId: random([...targetIds, null]) } }];
      });
      for (const { me, body } of chosen) expect(await act(me, body)).toEqual(OK);
      if (phase === "night") await expectNoLeak(watchers, settings);

      if (phase === "voting") {
        // Son səs səsverməni özü bitirib.
      } else if (phase === "night") {
        expect(await Promise.all(chosen.map(({ me }) => act(me, { phaseId, kind: "ready", targetId: null }))))
          .toEqual(chosen.map(() => OK));
      } else {
        await expire(host.code);
        await Promise.all(all.map(advance));
      }
      const next = await gameRow(host.code);
      expect(next.phase_id).not.toBe(phaseId);
      expect(next.state.phase).not.toBe(phase);
    }

    expect(phases.slice(0, 4)).toEqual(["role_reveal", "night", "morning", "discussion"]);
    const final = await expectNoLeak(watchers, settings);
    expect(["town", "mafia", "maniac", "draw"]).toContain(final[0].game!.winner);
    expect(final[0].game!.phaseEndsAt).toBeNull();
    if (isFirst) {
      await leave(watchers[7]);
      expect(await restart(host)).toEqual(OK);
      expect((await view(host)).players.map((p) => [p.role, p.status])).toEqual(all.map(() => [null, "waiting"]));
    }
  }
}, 60_000);
