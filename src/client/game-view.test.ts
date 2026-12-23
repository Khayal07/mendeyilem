import { describe, expect, it } from "vitest";
import { makeGameRoom, applyNightFixture } from "./fixtures/game";
import { nightSelection, actionTargets, morningEvents } from "./game-view";
import { phaseSeconds, timerText } from "./phase-clock";

describe("gecə görünüşü", () => {
  it("oyunçuları yalnız serverin hədəf siyahısından və eyni sırada göstərir", () => {
    const room = makeGameRoom({ phase: "night", role: "commissar" });
    const action = nightSelection(room.game)!;
    expect(actionTargets({ ...action, targetIds: ["p4", "naməlum", "p1"] }, room.players)
      .map((player) => player.name)).toEqual(["Tural", "Aysel"]);
  });

  it("Heç kim seçimini saxlayır, Hazıramdan sonra dəyişikliyi rədd edir", () => {
    const room = makeGameRoom({ phase: "night" });
    const phaseId = room.game.phaseId;
    expect(applyNightFixture(room, { phaseId, kind: "commissar_check", targetId: "p0" }).error).toBeTruthy();

    const picked = applyNightFixture(room, { phaseId, kind: "commissar_check", targetId: null }).room!;
    expect(nightSelection(picked.game)).toMatchObject({ chosen: true, chosenId: null });
    const ready = applyNightFixture(picked, { phaseId, kind: "ready", targetId: null }).room!;
    expect(ready.game.ready).toBe(true);
    expect(applyNightFixture(ready, { phaseId, kind: "commissar_check", targetId: "p1" }).error).toBeTruthy();
  });
});

it("səhər yalnız cari raundun ölümləri və aidiyyəti şəxsi xəbərləri göstərilir", () => {
  const room = makeGameRoom({ phase: "morning", deaths: "two", personal: "result" });
  const events = [...room.game.events, { id: "old", round: 1, type: "blocked" as const }];
  const morning = morningEvents(events, room.game.round);
  expect(morning.deaths).toHaveLength(2);
  expect(morning.personal.map((event) => event.type)).toEqual(["commissar_result"]);
  expect(morning.quiet).toBe(false);
});

it("taymer telefon saatından asılı olmayaraq server müddətini azaldır və sıfırda dayanır", () => {
  const serverTime = "2026-12-23T17:38:00Z";
  const endsAt = "2026-12-23T17:38:45Z";
  expect(timerText(phaseSeconds(serverTime, endsAt))).toBe("00:45");
  expect(phaseSeconds(serverTime, endsAt, 2000)).toBe(43);
  expect(phaseSeconds(serverTime, endsAt, 45_500)).toBe(0);
  expect(timerText(phaseSeconds(serverTime, null))).toBe("—");
});
