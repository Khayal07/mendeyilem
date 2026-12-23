import { ButtonLink } from "../components/ui";
import styles from "./page.module.css";

export default function HomePage() {
  return (
    <main className={styles.hero}>
      <div className={styles.inner}>
        <header className={styles.bar}>
          <span className={styles.genre}>Mafiya</span>
          <ButtonLink href="/qaydalar" tone="quiet">Qaydalar</ButtonLink>
        </header>
        <div className={styles.content}>
          <p className={styles.kicker}>5–20 nəfər</p>
          <h1><span>Mən</span>{" "}<span>Deyiləm</span></h1>
          <p className={styles.lead}>Gecə düşür. Kimə inanırsan?</p>
          <nav className={styles.actions} aria-label="Otağa giriş">
            <ButtonLink href="/otaq-yarat">Otaq yarat</ButtonLink>
            <ButtonLink href="/qosul" tone="secondary">Kodla qoşul</ButtonLink>
          </nav>
          <p className={styles.foot}>Dəvət linki ilə də qoşula bilərsən.</p>
        </div>
      </div>
    </main>
  );
}
