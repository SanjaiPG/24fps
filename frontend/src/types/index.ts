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
export type Person = { id: string; name: string; online: boolean; mic: boolean };
export type Room = {
  host: string;
  participants: Person[];
  playback: Playback;
};
export type Signal =
  | { type: "WEBRTC_OFFER" | "WEBRTC_ANSWER"; sdp: string }
  | { type: "ICE_CANDIDATE"; candidate: RTCIceCandidateInit }
  | { type: "CALL_READY" };
export type Control = "PLAYBACK_PLAY" | "PLAYBACK_PAUSE" | "PLAYBACK_PROGRESS";
export type Reaction = "like" | "love" | "laugh" | "wow" | "sad" | "thanks";
export type ChatMessage = {
  reactions: Record<string, {name:string;emoji:Reaction}>;
  id: string;
  sender: string;
  name: string;
  text: string;
  at: number;
  reply_to: string | null;
};
export type Client =
  | { type: "MIC_STATE"; enabled: boolean }
  | { type: "CHAT_REACT"; message_id: string; emoji: Reaction }
  | { type: "CHAT_SEND"; text: string; reply_to: string | null }
  | {type:"RENAME";name:string}
  | (Signal & { peer: string })
  | { type: Control; position: number; revision: number }
  | { type: "MEDIA_CHANGED"; media: Media; revision: number }
  | { type: "PING"; at: number }
  | { type: "PLAYBACK_SYNC" | "LEAVE_ROOM" };
export type Send = (m: Client) => void;
export type Server =
  | { type: "MIC_STATE"; id: string; enabled: boolean }
  | { type: "CHAT_REACTIONS"; message_id: string; reactions: ChatMessage["reactions"] }
  | (Signal & { peer: string })
  | ({ type: "ROOM_STATE"; now: number } & Room)
  | { type: "CHAT_MESSAGE"; message: ChatMessage }
  | { type: "JOINED"; history: ChatMessage[]; id: string; token: string; turn: RTCIceServer | null }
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
