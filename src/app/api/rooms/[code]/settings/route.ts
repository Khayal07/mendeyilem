import { parse, readJson, route } from "../../../../../server/http";
import { settingsRequest } from "../../../../../server/requests";
import { changeSettings } from "../../../../../server/rooms";

type Params = { code: string };

export const PATCH = route<Params>(async (request, { code }) =>
  changeSettings(request, code, parse(settingsRequest, await readJson(request), "BAD_SETTINGS")));
