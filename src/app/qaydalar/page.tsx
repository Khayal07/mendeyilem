import { EntryFrame } from "@/components/entry";
import { ButtonLink } from "@/components/ui";
import styles from "@/components/entry.module.css";

const rules = [
  ["Otağa qoşul", "5–20 nəfər oynaya bilər. Başlamaq üçün ən azı 5 nəfər onlayn olmalıdır."],
  ["Rolunu gizli saxla", "İlk gecə qətl olmur. Gecə bir seçim et. «Hazıram» seçimini kilidləyir."],
  ["Danış və səs ver", "Əvvəl 30 saniyə müzakirə edin. Sonra səsvermə açılır, söhbət davam edir. Hamı səs verən kimi nəticə açılır. Səslər bərabərdirsə və ya «Heç kim» öndədirsə, heç kim asılmır."],
  ["Şəhəri qoru", "Şəhər qalib gəlmək üçün mafiyanı və manyakı tapmalıdır. Komissar hər gecə bir nəfəri ya yoxlayır, ya vurur. Manyak tək oynayır."],
];

export default function RulesPage() {
  return (
    <main>
      <EntryFrame title="Necə oynanılır?" variant="rules">
        <ol className={styles.rules}>
          {rules.map(([title, text]) => <li key={title}><h2>{title}</h2><p>{text}</p></li>)}
        </ol>
        <ButtonLink href="/" className={styles.exit}>Başa düşdüm</ButtonLink>
      </EntryFrame>
    </main>
  );
}
