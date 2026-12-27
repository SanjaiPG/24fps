use crate::{errors::*, models::*, playback::Playback, signaling};
use tokio::sync::mpsc::Sender;
use uuid::Uuid;
pub const LIMIT: usize = 6;
fn validate_name(name: &str) -> Check<()> {
    if name.trim().is_empty() || name.chars().count() > 32 || name.chars().any(char::is_control) {
        return Err("Invalid name");
    }
    Ok(())
}
pub struct Member {
    pub person: Person,
    token: Uuid,
    pub connection: Uuid,
    tx: Option<Sender<String>>,
    away: u64,
}
pub struct Room {
    pub members: Vec<Member>,
    host: Uuid,
    shared: bool,
    playback: Playback,
    pub expires: u64,
}
pub fn send(tx: &Sender<String>, msg: &Output) {
    let _ = tx.try_send(serde_json::to_string(msg).unwrap());
}
impl Room {
    pub fn new(now: u64, ttl: u64) -> (Self, Uuid) {
        let host = Uuid::new_v4();
        let token = Uuid::new_v4();
        (
            Self {
                members: vec![Member {
                    person: Person {
                        id: host,
                        name: "Host".into(),
                        online: false,
                    },
                    token,
                    connection: Uuid::nil(),
                    tx: None,
                    away: now,
                }],
                host,
                shared: false,
                playback: Playback::default(),
                expires: now.saturating_add(ttl.saturating_mul(1000)),
            },
            token,
        )
    }
    fn broadcast(&self, msg: Output, except: Option<Uuid>) {
        for m in &self.members {
            if Some(m.person.id) != except
                && let Some(tx) = &m.tx
            {
                send(tx, &msg)
            }
        }
    }
    fn snapshot(&self, now: u64) {
        self.broadcast(
            Output::RoomState {
                host: self.host,
                shared: self.shared,
                participants: self.members.iter().map(|m| m.person.clone()).collect(),
                playback: &self.playback,
                now,
            },
            None,
        );
    }
    pub fn join(
        &mut self,
        name: String,
        token: Option<Uuid>,
        conn: Uuid,
        tx: Sender<String>,
        now: u64,
        turn: &Option<(String, String)>,
    ) -> Check<Uuid> {
        if now >= self.expires {
            return Err("Room expired");
        }
        validate_name(&name)?;
        let m = if let Some(t) = token {
            self.members
                .iter_mut()
                .find(|m| m.token == t)
                .ok_or(DENIED)?
        } else {
            if self.members.len() >= LIMIT {
                return Err(FULL);
            }
            self.members.push(Member {
                person: Person {
                    id: Uuid::new_v4(),
                    name: String::new(),
                    online: false,
                },
                token: Uuid::new_v4(),
                connection: conn,
                tx: None,
                away: 0,
            });
            self.members.last_mut().unwrap()
        };
        let id = m.person.id;
        m.connection = conn;
        m.person.name = name;
        m.person.online = true;
        send(
            &tx,
            &Output::Joined {
                id,
                token: m.token,
                turn: signaling::credentials(turn, id, self.expires),
            },
        );
        m.tx = Some(tx);
        self.broadcast(Output::ParticipantJoined { id }, Some(id));
        self.snapshot(now);
        Ok(id)
    }
    pub fn leave(&mut self, conn: Uuid, now: u64, explicit: bool) {
        let Some(m) = self.members.iter_mut().find(|m| m.connection == conn) else {
            return;
        };
        let id = m.person.id;
        m.person.online = false;
        m.tx = None;
        m.away = now;
        if explicit {
            self.members.retain(|m| m.person.id != id)
        }
        self.broadcast(Output::ParticipantLeft { id }, Some(id));
        self.prune(now);
        self.snapshot(now)
    }
    pub fn prune(&mut self, now: u64) {
        let n = self.members.len();
        self.members
            .retain(|m| m.person.online || now.saturating_sub(m.away) < 120000);
        if !self.members.iter().any(|m| m.person.id == self.host)
            && let Some(m) = self
                .members
                .iter()
                .find(|m| m.person.online)
                .or_else(|| self.members.first())
        {
            self.host = m.person.id
        }
        if self.members.len() != n {
            self.snapshot(now)
        }
    }
    pub fn handle(&mut self, conn: Uuid, input: Input, now: u64) -> Check<()> {
        let m = self
            .members
            .iter()
            .find(|m| m.connection == conn && m.person.online)
            .ok_or(DENIED)?;
        let id = m.person.id;
        let tx = m.tx.as_ref().unwrap();
        use Input::*;
        match input {
            Rename { name } => {
                validate_name(&name)?;
                self.members
                    .iter_mut()
                    .find(|m| m.connection == conn)
                    .ok_or(DENIED)?
                    .person
                    .name = name;
                self.snapshot(now)
            }
            Ping { at } => send(tx, &Output::Pong { at, now }),
            PlaybackSync => {
                let sync = Output::PlaybackSync {
                    playback: &self.playback,
                    now,
                    actor: None,
                    seek: true,
                };
                if id == self.host {
                    self.broadcast(sync, None);
                } else {
                    send(tx, &sync);
                }
            }
            WebrtcOffer { peer, .. }
            | WebrtcAnswer { peer, .. }
            | IceCandidate { peer, .. }
            | CallReady { peer } => {
                let target = self
                    .members
                    .iter()
                    .find(|x| x.person.id == peer && peer != id)
                    .and_then(|x| x.tx.as_ref())
                    .ok_or("Peer unavailable")?;
                send(target, &signaling::signal(input, id)?)
            }
            Controls { shared } if id == self.host => {
                self.shared = shared;
                self.snapshot(now)
            }
            Controls { .. } | JoinRoom { .. } | LeaveRoom => return Err("Forbidden"),
            _ if !self.shared && id != self.host => return Err("Host controls playback"),
            _ => match self.playback.update(input, now) {
                Ok(Some(seek)) => self.broadcast(
                    Output::PlaybackSync {
                        playback: &self.playback,
                        now,
                        actor: Some(id),
                        seek,
                    },
                    None,
                ),
                Err("Stale revision") => send(
                    tx,
                    &Output::PlaybackSync {
                        playback: &self.playback,
                        now,
                        actor: None,
                        seek: false,
                    },
                ),
                Err(e) => return Err(e),
                _ => {}
            },
        };
        Ok(())
    }
}
