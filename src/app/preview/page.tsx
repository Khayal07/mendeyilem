import Link from "next/link";
import HomePage from "../page";
import RulesPage from "../qaydalar/page";
import { PreviewCode, PreviewLobby, PreviewName } from "@/components/preview-lobby";
import { Timer } from "@/components/phase-timer";
import { PreviewGame } from "@/components/game/preview-game";
import type { GamePanel } from "@/components/game/game-screen";
import { makeGameRoom } from "@/client/fixtures/game";
import { makeDiscussionRoom, makeFinalRoom, makeVoteResultRoom, makeVotingRoom } from "@/client/fixtures/day";
import { roleCards } from "@/client/game-view";
import { DEMO_CODE, makeDemoRoom } from "@/client/fixtures/rooms";
import styles from "./preview.module.css";

const roles = ["citizen", "mafia", "don", "commissar", "doctor", "mistress", "maniac"] as const;

function game(options: Parameters<typeof makeGameRoom>[0], panel?: GamePanel) {
  return () => <PreviewGame fixture={makeGameRoom(options)} panel={panel} />;
}

const screens = [
  ["home", "Ana səhifə", () => <HomePage />],
  ["rules", "Qaydalar", () => <RulesPage />],
  ["create", "Otaq yarat", () => <PreviewName />],
  ["code", "Kodla qoşul", () => <PreviewCode />],
  ["code-error", "Otaq tapılmadı", () => <PreviewCode initialError="Bu kodla açıq otaq tapılmadı." />],
  ["name", "Adını yaz", () => <PreviewName code={DEMO_CODE} />],
  ["name-taken", "Ad tutulub", () => <PreviewName code={DEMO_CODE} occupied />],
  ["host", "Lobbi · Host", () => <PreviewLobby fixture={makeDemoRoom()} panel="players" />],
  ["guest", "Lobbi · iştirakçı", () => <PreviewLobby fixture={makeDemoRoom("guest")} panel="players" />],
  ["short", "Lobbi · oyunçu azdır", () => <PreviewLobby fixture={makeDemoRoom("short")} panel="players" />],
  ["settings", "Ayarlar", () => <PreviewLobby fixture={makeDemoRoom()} panel="settings" />],
  ["chat", "Lobbi chatı", () => <PreviewLobby fixture={makeDemoRoom()} panel="chat" />],
  ["invite", "Dəvət", () => <PreviewLobby fixture={makeDemoRoom()} panel="invite" />],
  ["manage", "Oyunçuları idarə et", () => <PreviewLobby fixture={makeDemoRoom()} panel="manage" />],
  ["menu", "Lobbi menyusu", () => <PreviewLobby fixture={makeDemoRoom()} panel="menu" />],
  ["timer", "Taymer", () => <div className={styles.timer}><Timer serverTime="2026-12-23T17:38:00Z" endsAt="2026-12-23T17:38:45Z" /></div>],
  ["role", "Rol · bağlı kart", game({ phase: "role_reveal", round: 1 })],
  ...roles.map((role) => [`role-${role}`, `Rol · ${roleCards[role].name}`, game({ phase: "role_reveal", role, round: 1 }, "role")] as const),
  ...roles.map((role) => [`night-${role}`, `Gecə · ${roleCards[role].name}`, game({ phase: "night", role })] as const),
  ["night-first", "İlk gecə · şübhə", game({ phase: "night", role: "don", round: 1 })],
  ["night-selected", "Gecə · seçim", game({ phase: "night", selected: true })],
  ["night-shoot", "Gecə · komissar vurur", game({ phase: "night", shooting: true })],
  ["night-ready", "Gecə · seçim kilidləndi", game({ phase: "night", selected: true, ready: true })],
  ["night-hidden", "Gecə · gizli ekran", game({ phase: "night", selected: true }, "hidden")],
  ["night-team-chat", "Gecə · komanda chatı", game({ phase: "night", role: "mafia" }, "chat")],
  ["night-general-chat", "Gecə · ümumi chat", game({ phase: "night" }, "chat")],
  ["night-dead", "Gecə · ölü oyunçu", game({ phase: "night", viewer: "dead" })],
  ["night-spectator", "Gecə · tamaşaçı", game({ phase: "night", viewer: "spectator" })],
  ["night-crowded", "Gecə · 20 oyunçu", game({ phase: "night", crowded: true })],
  ["morning", "Səhər · itkisiz gecə", game({ phase: "morning", round: 1 })],
  ["morning-death", "Səhər · ölən var", game({ phase: "morning", deaths: "one" })],
  ["morning-two", "Səhər · iki itki", game({ phase: "morning", deaths: "two" })],
  ["morning-result", "Səhər · yoxlamanın nəticəsi", game({ phase: "morning", personal: "result" }, "personal")],
  ["morning-blocked", "Səhər · bloklandın", game({ phase: "morning", role: "doctor", personal: "blocked" }, "personal")],
  ["morning-empty", "Səhər · şəxsi xəbər yoxdur", game({ phase: "morning", viewer: "spectator" }, "personal")],
  ["discussion", "Müzakirə · chat", () => <PreviewGame fixture={makeDiscussionRoom()} />],
  ["discussion-players", "Müzakirə · oyunçular", () => <PreviewGame fixture={makeDiscussionRoom()} panel="players" />],
  ["discussion-dead", "Müzakirə · ölü oyunçu", () => <PreviewGame fixture={makeDiscussionRoom("dead")} />],
  ["discussion-spectator", "Müzakirə · tamaşaçı", () => <PreviewGame fixture={makeDiscussionRoom("spectator")} />],
  ["voting", "Səsvermə · açıq", () => <PreviewGame fixture={makeVotingRoom()} />],
  ["voting-selected", "Səsvermə · səs verildi", () => <PreviewGame fixture={makeVotingRoom("alive", true)} />],
  ["voting-ballots", "Səsvermə · açıq səslər", () => <PreviewGame fixture={makeVotingRoom("alive", true)} panel="ballots" />],
  ["voting-chat", "Səsvermə · chat", () => <PreviewGame fixture={makeVotingRoom()} panel="vote-chat" />],
  ["voting-dead", "Səsvermə · ölü oyunçu", () => <PreviewGame fixture={makeVotingRoom("dead")} />],
  ["voting-spectator", "Səsvermə · tamaşaçı", () => <PreviewGame fixture={makeVotingRoom("spectator")} />],
  ["voting-expired", "Səsvermə · vaxt bitib", () => <PreviewGame fixture={makeVotingRoom("alive", false, true)} />],
  ["vote-result", "Nəticə · asılan var", () => <PreviewGame fixture={makeVoteResultRoom()} />],
  ["vote-result-hidden", "Nəticə · rol gizlidir", () => <PreviewGame fixture={makeVoteResultRoom("hidden")} />],
  ["vote-result-tie", "Nəticə · bərabər səslər", () => <PreviewGame fixture={makeVoteResultRoom("tie")} />],
  ["vote-result-none", "Nəticə · səs yoxdur", () => <PreviewGame fixture={makeVoteResultRoom("none")} />],
  ["final", "Final · şəhər", () => <PreviewGame fixture={makeFinalRoom()} />],
  ["final-mafia", "Final · mafiya", () => <PreviewGame fixture={makeFinalRoom("mafia")} />],
  ["final-maniac", "Final · manyak", () => <PreviewGame fixture={makeFinalRoom("maniac")} />],
  ["final-draw", "Final · heç-heçə", () => <PreviewGame fixture={makeFinalRoom("draw")} />],
  ["final-guest", "Final · iştirakçı", () => <PreviewGame fixture={makeFinalRoom("town", "guest")} />],
  ["final-spectator", "Final · tamaşaçı", () => <PreviewGame fixture={makeFinalRoom("town", "spectator")} />],
  ["final-chat", "Final · chat", () => <PreviewGame fixture={makeFinalRoom()} panel="chat" />],
] as const;

const href = (screen: string) => `/preview?ekran=${screen}`;

export default async function PreviewPage({ searchParams }: { searchParams: Promise<{ ekran?: string | string[] }> }) {
  const { ekran } = await searchParams;
  const index = Math.max(0, screens.findIndex(([id]) => id === ekran));
  const [id, title, Screen] = screens[index];

  return (
    <>
      <nav className={styles.nav} aria-label="Ekran önizləmələri">
        <div className={styles.bar}>
          {index > 0 && <Link href={href(screens[index - 1][0])}>Əvvəlki</Link>}
          <strong>{index + 1} / {screens.length} · {title}</strong>
          {index < screens.length - 1 && <Link href={href(screens[index + 1][0])}>Növbəti</Link>}
        </div>
        <details>
          <summary>Bütün önizləmələr</summary>
          <div className={styles.list}>
            {screens.map(([key, label]) => <Link key={key} href={href(key)} aria-current={key === id ? "page" : undefined}>{label}</Link>)}
          </div>
        </details>
      </nav>
      <div key={id}><Screen /></div>
    </>
  );
}
