import { route } from "../../../../../server/http";
import { startGame } from "../../../../../server/game";

type Params = { code: string };

export const POST = route<Params>((request, { code }) => startGame(request, code));
