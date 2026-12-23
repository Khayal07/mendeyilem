import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import HomePage from "./page";

test("ana səhifədə oyun adı və giriş keçidləri görünür", () => {
  const html = renderToStaticMarkup(<HomePage />);

  expect(html).toContain("<h1");
  expect(html).toContain("<span>Mən</span> <span>Deyiləm</span>");
  expect(html).toContain("Gecə düşür. Kimə inanırsan?");
  expect(html).toMatch(/href="\/qaydalar"[^>]*>Qaydalar<\/a>/);
  expect(html).toMatch(/href="\/otaq-yarat"[^>]*>Otaq yarat<\/a>/);
  expect(html).toMatch(/href="\/qosul"[^>]*>Kodla qoşul<\/a>/);
});
