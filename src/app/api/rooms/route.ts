import { parse, readJson, route } from "../../../server/http";
import { joinRequest } from "../../../server/requests";
import { createRoom } from "../../../server/rooms";

export const POST = route(async (request) =>
  createRoom(parse(joinRequest, await readJson(request))));
