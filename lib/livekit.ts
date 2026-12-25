import { config } from "@/lib/config";
import { enc, parseRoomState, type LiveEvent, type RoomState } from "@/lib/live-events";
import { AccessToken, DataPacket_Kind, EgressClient, EncodedFileOutput, EncodedFileType, RoomServiceClient, S3Upload } from "livekit-server-sdk";

export const wsUrl = () => config.livekitUrl;
const httpUrl = () => config.livekitUrl.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
const key = () => process.env.LIVEKIT_API_KEY!;
const secret = () => process.env.LIVEKIT_API_SECRET!;

export async function makeToken(opts: { identity: string; name: string; room: string; publish: boolean }) {
  const at = new AccessToken(key(), secret(), { identity: opts.identity, name: opts.name, ttl: "4h" });
  at.addGrant({ room: opts.room, roomJoin: true, canPublish: opts.publish, canSubscribe: true, canPublishData: true });
  return at.toJwt();
}

/** Records the whole room to an MP4 in the replays bucket. Webhook marks it ready when done. */
export async function startRecording(room: string, streamId: string) {
  const egress = new EgressClient(httpUrl(), key(), secret());
  const file = new EncodedFileOutput({
    fileType: EncodedFileType.MP4,
    filepath: `${streamId}.mp4`,
    output: {
      case: "s3",
      value: new S3Upload({
        bucket: process.env.RECORDINGS_S3_BUCKET ?? "replays",
        endpoint: process.env.RECORDINGS_S3_ENDPOINT ?? "",
        region: process.env.RECORDINGS_S3_REGION ?? "",
        accessKey: process.env.RECORDINGS_S3_ACCESS_KEY ?? "",
        secret: process.env.RECORDINGS_S3_SECRET ?? "",
        forcePathStyle: true,
      }),
    },
  });
  const info = await egress.startRoomCompositeEgress(room, { file }, { layout: "single-speaker" });
  return info.egressId;
}

/** Create the room up front so recording can start right away (no timers in serverless). */
export async function createRoom(room: string, state: RoomState) {
  const svc = new RoomServiceClient(httpUrl(), key(), secret());
  await svc.createRoom({ name: room, emptyTimeout: 120, departureTimeout: 60, metadata: JSON.stringify(state) });
}

export async function endRoom(room: string) {
  const svc = new RoomServiceClient(httpUrl(), key(), secret());
  await svc.deleteRoom(room).catch(() => {});
}

const rooms = () => new RoomServiceClient(httpUrl(), key(), secret());

/** Shows an event to everyone in the live, as the server (viewers can't send gifts or comments themselves). */
export const sendToRoom = (room: string, e: LiveEvent) => rooms().sendData(room, enc(e), DataPacket_Kind.RELIABLE, {});

/** Comments on/off and who is muted, for this live only. */
export async function getRoomState(room: string): Promise<RoomState> {
  return parseRoomState((await rooms().listRooms([room]))[0]?.metadata);
}
export const setRoomState = (room: string, s: RoomState) => rooms().updateRoomMetadata(room, JSON.stringify(s));
export const removeFromRoom = (room: string, userId: string) => rooms().removeParticipant(room, userId).catch(() => {}); // not in the room = fine

/** Real viewer counts per room from LiveKit (participants minus the host). Empty if LiveKit isn't set up. */
export async function viewerCounts(rooms: string[]): Promise<Record<string, number>> {
  if (!rooms.length || !httpUrl() || !process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET) return {};
  try {
    const list = await new RoomServiceClient(httpUrl(), key(), secret()).listRooms(rooms);
    return Object.fromEntries(list.map((r) => [r.name, Math.max(r.numParticipants - 1, 0)]));
  } catch {
    return {};
  }
}

/** Which of these rooms LiveKit no longer has. Throws if LiveKit can't be reached, so nothing gets closed by mistake. */
export async function missingRooms(rooms: string[]): Promise<string[]> {
  const open = new Set((await new RoomServiceClient(httpUrl(), key(), secret()).listRooms(rooms)).map((r) => r.name));
  return rooms.filter((r) => !open.has(r));
}
