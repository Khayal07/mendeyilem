import { deleteOldRooms } from "../../../../server/cleanup";
import { route } from "../../../../server/http";

// Vercel Cron çağırır, vaxtı vercel.json-dadır.
export const GET = route((request) => deleteOldRooms(request));
