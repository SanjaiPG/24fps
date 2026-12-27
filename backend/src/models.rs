use crate::playback::{Media, Playback};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
#[derive(Deserialize, Debug)]
#[serde(tag = "type", rename_all = "SCREAMING_SNAKE_CASE", deny_unknown_fields)]
pub enum Input {
    JoinRoom {
        name: String,
        token: Option<Uuid>,
    },
    ChatReact {
        message_id: Uuid,
        emoji: Reaction,
    },
    ChatSend {
        text: String,
        reply_to: Option<Uuid>,
    },
    MicState {
        enabled: bool,
    },
    Rename {
        name: String,
    },
    LeaveRoom,
    Ping {
        at: u64,
    },
    PlaybackPlay {
        revision: u64,
        position: f64,
    },
    PlaybackPause {
        revision: u64,
        position: f64,
    },
    PlaybackProgress {
        revision: u64,
        position: f64,
    },
    PlaybackSync,
    MediaChanged {
        revision: u64,
        media: Media,
    },
    WebrtcOffer {
        peer: Uuid,
        sdp: String,
    },
    WebrtcAnswer {
        peer: Uuid,
        sdp: String,
    },
    IceCandidate {
        peer: Uuid,
        candidate: Candidate,
    },
    CallReady {
        peer: Uuid,
    },
}
#[derive(Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Candidate {
    pub candidate: String,
    pub sdp_mid: Option<String>,
    pub sdp_m_line_index: Option<u16>,
    pub username_fragment: Option<String>,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Reaction {
    Like,
    Love,
    Laugh,
    Wow,
    Sad,
    Thanks,
}
#[derive(Clone, Serialize)]
pub struct ReactionVote {
    pub name: String,
    pub emoji: Reaction,
}
pub type Reactions = std::collections::HashMap<Uuid, ReactionVote>;

#[derive(Serialize)]
pub struct ChatMessage {
    pub reactions: Reactions,
    pub id: Uuid,
    pub sender: Uuid,
    pub name: String,
    pub text: String,
    pub at: u64,
    pub reply_to: Option<Uuid>,
}
#[derive(Serialize, Clone)]
pub struct Person {
    pub id: Uuid,
    pub name: String,
    pub online: bool,
    pub mic: bool,
}
#[derive(Serialize)]
#[serde(tag = "type", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Output<'a> {
    ChatReactions {
        message_id: Uuid,
        reactions: &'a Reactions,
    },
    ChatMessage {
        message: &'a ChatMessage,
    },
    Joined {
        history: &'a std::collections::VecDeque<ChatMessage>,
        id: Uuid,
        token: Uuid,
        turn: Option<Turn>,
    },
    RoomState {
        host: Uuid,
        participants: Vec<Person>,
        playback: &'a Playback,
        now: u64,
    },
    ParticipantJoined {
        id: Uuid,
    },
    MicState {
        id: Uuid,
        enabled: bool,
    },
    ParticipantLeft {
        id: Uuid,
    },
    PlaybackSync {
        playback: &'a Playback,
        now: u64,
        actor: Option<Uuid>,
        seek: bool,
    },
    Pong {
        at: u64,
        now: u64,
    },
    Error {
        message: &'static str,
    },
    WebrtcOffer {
        peer: Uuid,
        sdp: String,
    },
    WebrtcAnswer {
        peer: Uuid,
        sdp: String,
    },
    IceCandidate {
        peer: Uuid,
        candidate: Candidate,
    },
    CallReady {
        peer: Uuid,
    },
}
#[derive(Serialize)]
pub struct Turn {
    pub urls: Vec<String>,
    pub username: String,
    pub credential: String,
}
