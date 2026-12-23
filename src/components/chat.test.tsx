import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import type { ChatMessage } from "@/shared/types";
import { Chat } from "./chat";

const message: ChatMessage = {
  id: 1,
  channel: "dead",
  playerId: "other",
  name: "Nərmin",
  text: "Əvvəlki mesaj.",
  createdAt: "2026-12-23T17:38:00Z",
};

test("chat ekrandan aldığı kanalı və mesajları göstərir", () => {
  const output = renderToStaticMarkup(<Chat title="Ölülərin chatı" messages={[message]} meId="viewer" />);

  expect(output).toContain('aria-label="Ölülərin chatı"');
  expect(output).toContain("Əvvəlki mesaj.");
  expect(output).not.toContain('aria-label="Mesaj yaz"');
});

test("yazma imkanı veriləndə mesaj sahəsi göstərilir", () => {
  const output = renderToStaticMarkup(<Chat messages={[]} meId="viewer" onSend={() => undefined} />);

  expect(output).toContain('aria-label="Mesaj yaz"');
  expect(output).toContain("Göndər");
});
