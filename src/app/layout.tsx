import type { Metadata } from "next";
import { Inter, Noto_Serif } from "next/font/google";
import type { ReactNode } from "react";
import styles from "./base.module.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-text", display: "swap" });
const notoSerif = Noto_Serif({ subsets: ["latin", "latin-ext"], variable: "--font-title", display: "swap" });

export const metadata: Metadata = {
  title: "Mən Deyiləm",
  description: "Dostlarınla otaq yarat və mafiya oyna.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="az">
      <body className={`${styles.body} ${inter.variable} ${notoSerif.variable}`}>{children}</body>
    </html>
  );
}
