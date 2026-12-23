import { route } from "../../../../../server/http";
import { restartGame } from "../../../../../server/game";

type Params = { code: string };

export const POST = route<Params>((request, { code }) => restartGame(request, code));
