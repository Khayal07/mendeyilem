import { afterEach, expect, it, vi } from "vitest";
import { joinRoom, roomApi } from "./api";
import { forgetRoomToken, readRoomToken, saveRoomToken } from "./room-token";

afterEach(() => { vi.unstubAllGlobals(); });

it("tokeni yalnız Authorization başlığında göndərir, after URL sorğu parametridir", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ code: "K7R4M" }));
  vi.stubGlobal("fetch", fetch);

  await roomApi("K7R4M", "test-token").state(16);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("/api/rooms/K7R4M/state?after=16");
  expect(new Headers(options?.headers).get("Authorization")).toBe("Bearer test-token");
  expect(options?.cache).toBe("no-store");
  expect(options?.body).toBeUndefined();
});

it("serverin xəta kodunu və mətnini saxlayır", async () => {
  const fetch = vi.fn(async () => Response.json({
    error: { code: "NAME_TAKEN", message: "Bu ad artıq tutulub." },
  }, { status: 409 }));
  vi.stubGlobal("fetch", fetch);

  await expect(joinRoom("K7R4M", { name: "Aysel" }))
    .rejects.toMatchObject({ code: "NAME_TAKEN", status: 409, message: "Bu ad artıq tutulub." });
});

it("brauzer yaddaşı bağlı olanda otaq tokenini cari tabda saxlayıb silə bilir", () => {
  const unavailable = () => { throw new Error("Storage unavailable"); };
  vi.stubGlobal("localStorage", { getItem: unavailable, setItem: unavailable, removeItem: unavailable });
  expect(readRoomToken("N8R4M")).toBeNull();
  saveRoomToken("N8R4M", "test-token");
  expect(readRoomToken("N8R4M")).toBe("test-token");
  forgetRoomToken("N8R4M", "test-token");
  expect(readRoomToken("N8R4M")).toBeNull();
});
