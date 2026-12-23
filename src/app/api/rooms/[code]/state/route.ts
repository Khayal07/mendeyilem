import { parse, route } from "../../../../../server/http";
import { afterParam } from "../../../../../server/requests";
import { getState } from "../../../../../server/rooms";

type Params = { code: string };

export const GET = route<Params>(async (request, { code }) => {
  const after = new URL(request.url).searchParams.get("after") ?? 0;
  return getState(request, code, parse(afterParam, after));
});
