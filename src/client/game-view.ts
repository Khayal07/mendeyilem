import type { ActionKind, AvailableAction, GameEvent, GameView, PlayerView, Role, RoomView } from "@/shared/types";

export type ActiveRoom = RoomView & { game: GameView };

export const roleCards = {
  citizen: {
    name: "Vətəndaş", side: "Şəhər tərəfi",
    description: "Müzakirədə şübhələrini bölüş və səsvermədə mafiyanı tap.",
    note: "Gecə şübhələndiyin adamı seç. Bu cavab gizli qalır və oyuna təsir etmir.",
  },
  mafia: {
    name: "Mafiya", side: "Mafiya tərəfi",
    description: "Komandanla bir qurbana səs ver. Mafiya üzvləri bir-birinin seçimini Chat-da görə bilir.",
    note: "İlk gecə şübhələndiyin adamı seç. Komanda üzvünə qurban kimi səs verə bilməzsən.",
  },
  don: {
    name: "Don", side: "Mafiya tərəfi",
    description: "Mafiya ilə bir qurbana səs ver. Ən çox səs alanlar bərabərdirsə və namizədin onların arasındadırsa, o seçilir.",
    note: "İlk gecə şübhələndiyin adamı seç. «Heç kim» ən çox səs alarsa və ya birinciliyi bölüşərsə, qətl olmur.",
  },
  commissar: {
    name: "Komissar", side: "Şəhər tərəfi",
    description: "Hər gecə bir nəfəri ya yoxla, ya da vur. Yoxlasan, səhər onun mafiya, manyak və ya təmiz olduğunu öyrənəcəksən.",
    note: "Vurduğun adam günahsız da ola bilər. Birinci gecə yalnız yoxlaya bilərsən.",
  },
  doctor: {
    name: "Həkim", side: "Şəhər tərəfi",
    description: "Bir nəfəri həmin gecə mafiyadan, manyakdan və komissarın gülləsindən qoru. Özünü yalnız bir dəfə seçə bilərsən.",
    note: "Eyni adamı ardıcıl iki gecə seçə bilməzsən. İlk gecə yalnız şübhələndiyin adamı seç.",
  },
  mistress: {
    name: "Məşuqə", side: "Şəhər tərəfi",
    description: "Bir nəfərin bu gecəki hərəkətini blokla. Mafiya üzvünü seçsən, yalnız həmin adamın səsi ləğv olunur.",
    note: "İlk gecə də bloklaya bilərsən. Eyni adamı dalbadal seçə bilməzsən.",
  },
  maniac: {
    name: "Manyak", side: "Tək oynayırsan",
    description: "Hər gecə bir qurban seç. Mafiya qalmayıbsa və sağ qalanların sayı ikidən çox deyilsə, qalib gəlirsən.",
    note: "İlk gecə şübhələndiyin adamı seç.",
  },
} satisfies Record<Role, { name: string; side: string; description: string; note: string }>;

const questions = {
  mafia_kill: "Kimi seçirsən?",
  commissar_check: "Kimi yoxlayırsan?",
  commissar_kill: "Kimi vurursan?",
  doctor_save: "Kimi qoruyursan?",
  mistress_block: "Kimi bloklayırsan?",
  maniac_kill: "Kimi seçirsən?",
  suspect: "Kimdən şübhələnirsən?",
} satisfies Record<Exclude<ActionKind, "ready" | "vote">, string>;

type NightKind = keyof typeof questions;
export type NightSelection = AvailableAction & { kind: NightKind };
export type NightCommand =
  | { phaseId: string; kind: NightKind; targetId: string | null }
  | { phaseId: string; kind: "ready"; targetId: null };

// Yalnız komissarın iki hərəkəti var, biri seçilir.
const modeNames: Partial<Record<NightKind, string>> = { commissar_check: "Yoxla", commissar_kill: "Vur" };

export function nightSelections(game: GameView): NightSelection[] {
  return game.actions.filter((action): action is NightSelection => Object.hasOwn(questions, action.kind));
}

export function nightModeName(action: NightSelection) {
  return modeNames[action.kind] ?? nightQuestion(action);
}

// Qeydə alınan seçim. Seçim yoxdursa, undefined.
export function nightChoiceText(selections: readonly NightSelection[], players: readonly PlayerView[]) {
  const chosen = selections.find((action) => action.chosen);
  if (!chosen) return undefined;
  if (chosen.chosenId === null) return "Heç kim";
  const name = players.find((player) => player.id === chosen.chosenId)?.name ?? "Oyunçu";
  return selections.length > 1 ? `${nightModeName(chosen)}: ${name}` : name;
}

export function nightQuestion(action: NightSelection) {
  return questions[action.kind];
}

export function actionTargets(action: Pick<AvailableAction, "targetIds">, players: readonly PlayerView[]) {
  const byId = new Map(players.map((player) => [player.id, player]));
  return action.targetIds.flatMap((id) => {
    const player = byId.get(id);
    return player ? [player] : [];
  });
}

export function isMafia(role: Role | null) {
  return role === "mafia" || role === "don";
}

type PersonalMorningEvent = { id: string; type: "blocked" } | Extract<GameEvent, { type: "commissar_result" }>;

export function morningEvents(events: readonly GameEvent[], round: number) {
  const current = events.filter((event) => event.round === round);
  return {
    deaths: current.flatMap((event) => event.type === "died"
      ? [{ id: event.id, playerId: event.playerId, role: event.role }]
      : []),
    quiet: current.some((event) => event.type === "nobody_died"),
    personal: current.flatMap<PersonalMorningEvent>((event) => {
      if (event.type === "commissar_result") return [event];
      if (event.type === "blocked") return [{ id: event.id, type: "blocked" }];
      return [];
    }),
  };
}
