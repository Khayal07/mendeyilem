import type { z } from "zod";
import type { ErrorCode, ErrorResponse } from "../shared/api";

const ERRORS: Record<ErrorCode, { status: number; message: string }> = {
  BAD_REQUEST: { status: 400, message: "Sorğu düzgün deyil" },
  BAD_SETTINGS: { status: 400, message: "Ayarlar düzgün deyil" },
  UNAUTHORIZED: { status: 401, message: "Bu otaqda deyilsən, yenidən gir" },
  NOT_HOST: { status: 403, message: "Bunu yalnız host edə bilər" },
  NOT_ALLOWED: { status: 403, message: "İndi bunu etmək olmaz" },
  NOT_FOUND: { status: 404, message: "Belə otaq yoxdur" },
  NAME_TAKEN: { status: 409, message: "Bu ad artıq tutulub" },
  ROOM_FULL: { status: 409, message: "Otaq doludur" },
  PHASE_OVER: { status: 409, message: "Mərhələ artıq bitib" },
  TOO_FAST: { status: 429, message: "Çox tez-tez yazırsan" },
  INTERNAL: { status: 500, message: "Alınmadı, yenidən cəhd et" },
};

// Mesaj oyunçuya göstərilir.
export class ApiError extends Error {
  override name = "ApiError";
  constructor(readonly code: ErrorCode, message = ERRORS[code].message) {
    super(message);
  }
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Bütün route-ların sarğısı. Gözlənilməyən xətanın mətni yalnız server loguna düşür.
export function route<Params>(handle: (request: Request, params: Params) => Promise<unknown>) {
  return async (request: Request, context: { params: Promise<Params> }): Promise<Response> => {
    try {
      return json(await handle(request, await context.params));
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      const { code, message } = error instanceof ApiError ? error : new ApiError("INTERNAL");
      return json({ error: { code, message } } satisfies ErrorResponse, ERRORS[code].status);
    }
  };
}

export function parse<T>(
  schema: z.ZodType<T>, input: unknown, code: "BAD_REQUEST" | "BAD_SETTINGS" = "BAD_REQUEST",
): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApiError(code);
  return result.data;
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError("BAD_REQUEST");
  }
}
