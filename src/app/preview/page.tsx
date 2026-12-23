import Link from "next/link";
import HomePage from "../page";
import RulesPage from "../qaydalar/page";
import { CodeEntry, NameEntry } from "@/components/entry";
import { PreviewLobby, PreviewName } from "@/components/room-client";
import { Timer } from "@/components/ui";
import { DEMO_CODE, makeDemoRoom } from "@/client/fixtures/rooms";
import styles from "./preview.module.css";

const screens = [
  ["home", "Ana səhifə", () => <HomePage />],
  ["rules", "Qaydalar", () => <RulesPage />],
  ["create", "Otaq yarat", () => <NameEntry />],
  ["code", "Kodla qoşul", () => <CodeEntry />],
  ["code-error", "Otaq tapılmadı", () => <CodeEntry initialError="Bu kodla açıq otaq tapılmadı." />],
  ["name", "Adını yaz", () => <PreviewName code={DEMO_CODE} />],
  ["name-taken", "Ad tutulub", () => <PreviewName code={DEMO_CODE} occupied />],
  ["host", "Lobbi · aparıcı", () => <PreviewLobby fixture={makeDemoRoom()} panel="players" />],
  ["guest", "Lobbi · iştirakçı", () => <PreviewLobby fixture={makeDemoRoom("guest")} panel="players" />],
  ["short", "Lobbi · oyunçu azdır", () => <PreviewLobby fixture={makeDemoRoom("short")} panel="players" />],
  ["settings", "Ayarlar", () => <PreviewLobby fixture={makeDemoRoom()} panel="settings" />],
  ["chat", "Lobbi chatı", () => <PreviewLobby fixture={makeDemoRoom()} panel="chat" />],
  ["invite", "Dəvət", () => <PreviewLobby fixture={makeDemoRoom()} panel="invite" />],
  ["manage", "Oyunçuları idarə et", () => <PreviewLobby fixture={makeDemoRoom()} panel="manage" />],
  ["menu", "Lobbi menyusu", () => <PreviewLobby fixture={makeDemoRoom()} panel="menu" />],
  ["timer", "Taymer", () => <div className={styles.timer}><Timer serverTime="2026-12-23T17:38:00Z" endsAt="2026-12-23T17:38:45Z" /></div>],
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
