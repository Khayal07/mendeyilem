import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import HomePage from "./page";

test("ana səhifədə yalnız başlıq var", () => {
  expect(renderToStaticMarkup(<HomePage />)).toBe("<h1>Mən Deyiləm</h1>");
});
