import { CodeEntry } from "@/components/entry";
import { RoomClient } from "@/components/room-client";
import { isRoomCode, normalizeCode } from "@/client/fixtures/local-room";
import { DEMO_CODE, makeDemoRoom } from "@/client/fixtures/rooms";

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const code = normalizeCode((await params).code);
  return (
    <main>
      {isRoomCode(code) ? <RoomClient key={code} code={code} fixture={code === DEMO_CODE ? makeDemoRoom("visitor") : null} />
        : <CodeEntry initialError="Otaq kodu yanlışdır. Kodu yoxlayıb yenidən cəhd et." />}
    </main>
  );
}
