import { parse, readJson, route } from "../../../../../server/http";
import { removeRequest } from "../../../../../server/requests";
import { removeFromRoom } from "../../../../../server/rooms";

type Params = { code: string };

export const POST = route<Params>(async (request, { code }) => {
  const { playerId } = parse(removeRequest, await readJson(request));
  return removeFromRoom(request, code, playerId);
});
