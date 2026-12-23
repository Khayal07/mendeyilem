import { parse, readJson, route } from "../../../../../server/http";
import { joinRequest } from "../../../../../server/requests";
import { joinRoom } from "../../../../../server/rooms";

type Params = { code: string };

export const POST = route<Params>(async (request, { code }) =>
  joinRoom(code, parse(joinRequest, await readJson(request))));
