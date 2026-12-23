import { z } from "zod";
import {
  MESSAGE_MAX_LENGTH, NAME_MAX_LENGTH,
  type ActionRequest, type JoinRequest, type MessageRequest, type RemoveRequest, type SettingsRequest,
} from "../shared/api";

// Postgres sıfır simvolunu və yarımçıq emojini mətn kimi qəbul etmir.
const text = (max: number) => z.string().trim().min(1).max(max)
  .refine((value) => value.isWellFormed() && !value.includes("\0"));

export const joinRequest = z.object({
  name: text(NAME_MAX_LENGTH),
}) satisfies z.ZodType<JoinRequest>;

export const messageRequest = z.object({
  channel: z.enum(["all", "mafia", "dead"]),
  text: text(MESSAGE_MAX_LENGTH),
}) satisfies z.ZodType<MessageRequest>;

export const actionRequest = z.object({
  phaseId: z.uuid(),
  kind: z.enum([
    "mafia_kill", "commissar_check", "commissar_kill", "doctor_save", "mistress_block",
    "maniac_kill", "suspect", "ready", "vote",
  ]),
  targetId: z.uuid().nullable(),
}) satisfies z.ZodType<ActionRequest>;

export const removeRequest = z.object({
  playerId: z.uuid(),
}) satisfies z.ZodType<RemoveRequest>;

export const settingsRequest = z.object({
  mode: z.enum(["online", "in_person"]),
  revealRoleOnDeath: z.boolean(),
  mafiaCount: z.literal(["auto", 1, 2, 3, 4]),
  roles: z.object({
    doctor: z.boolean(), don: z.boolean(), mistress: z.boolean(), maniac: z.boolean(),
  }),
  votingSeconds: z.literal([60, 120, 180]),
  voice: z.literal(false), // 3-cü mərhələyə qədər
}) satisfies z.ZodType<SettingsRequest>;

export const afterParam = z.coerce.number().int().nonnegative();
