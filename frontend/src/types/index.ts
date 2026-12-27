export type Media = {
  kind:
    | "movie"
    | "tv"
    | "anime"
    | "youtube"
    | "vimeo"
    | "video"
    | "hls"
    | "dash"
    | "local";
  title?: string;
  source?: string;
  id: number;
  season: number;
  episode: number;
};
export type Playback = {
  media: Media | null;
  position: number;
  playing: boolean;
  timestamp: number;
  revision: number;
};
export type Person = { id: string; name: string; online: boolean };
export type Room = {
  host: string;
  participants: Person[];
  shared: boolean;
  playback: Playback;
};
export type Signal =
  | { type: "WEBRTC_OFFER" | "WEBRTC_ANSWER"; sdp: string }
  | { type: "ICE_CANDIDATE"; candidate: RTCIceCandidateInit }
  | { type: "CALL_READY" };
export type Control = "PLAYBACK_PLAY" | "PLAYBACK_PAUSE" | "PLAYBACK_PROGRESS";
export type Client =
  | {type:"RENAME";name:string}
  | (Signal & { peer: string })
  | { type: Control; position: number; revision: number }
  | { type: "MEDIA_CHANGED"; media: Media; revision: number }
  | { type: "CONTROLS"; shared: boolean }
  | { type: "PING"; at: number }
  | { type: "PLAYBACK_SYNC" | "LEAVE_ROOM" };
export type Send = (m: Client) => void;
export type Server =
  | (Signal & { peer: string })
  | ({ type: "ROOM_STATE"; now: number } & Room)
  | { type: "JOINED"; id: string; token: string; turn: RTCIceServer | null }
  | { type: "PONG"; at: number; now: number }
  | { type: "ERROR"; message: string }
  | {
      type: "PLAYBACK_SYNC";
      now: number;
      actor: string | null;
      seek: boolean;
      playback: Playback;
    }
  | { type: "PARTICIPANT_JOINED" | "PARTICIPANT_LEFT"; id: string };
