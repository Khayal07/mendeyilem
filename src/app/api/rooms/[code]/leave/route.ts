import { route } from "../../../../../server/http";
import { leaveRoom } from "../../../../../server/rooms";

type Params = { code: string };

export const POST = route<Params>((request, { code }) => leaveRoom(request, code));
