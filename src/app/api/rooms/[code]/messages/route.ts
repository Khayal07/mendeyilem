import { parse, readJson, route } from "../../../../../server/http";
import { messageRequest } from "../../../../../server/requests";
import { sendMessage } from "../../../../../server/rooms";

type Params = { code: string };

export const POST = route<Params>(async (request, { code }) =>
  sendMessage(request, code, parse(messageRequest, await readJson(request))));
