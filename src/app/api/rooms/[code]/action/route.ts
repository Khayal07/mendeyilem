import { submitAction } from "../../../../../server/game";
import { parse, readJson, route } from "../../../../../server/http";
import { actionRequest } from "../../../../../server/requests";

type Params = { code: string };

export const POST = route<Params>(async (request, { code }) =>
  submitAction(request, code, parse(actionRequest, await readJson(request))));
