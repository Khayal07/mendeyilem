import { route } from "../../../../../server/http";
import { advanceGame } from "../../../../../server/game";

type Params = { code: string };

export const POST = route<Params>((request, { code }) => advanceGame(request, code));
