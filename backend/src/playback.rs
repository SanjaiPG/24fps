use crate::{errors::Check, models::Input};
use serde::{Deserialize, Serialize};
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Movie,
    Tv,
    Anime,
    Youtube,
    Vimeo,
    Video,
    Hls,
    Dash,
    Local,
}
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Media {
    pub kind: Kind,
    pub id: u32,
    pub season: u16,
    pub episode: u16,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub title: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub source: String,
}
#[derive(Serialize, Default)]
pub struct Playback {
    pub media: Option<Media>,
    pub playing: bool,
    pub position: f64,
    pub timestamp: u64,
    pub revision: u64,
}
impl Media {
    fn valid(&self) -> bool {
        if self.id == 0
            || self.season == 0
            || self.episode == 0
            || self.title.len() > 512
            || self.title.chars().any(char::is_control)
        {
            return false;
        }
        let s = &self.source;
        match self.kind {
            Kind::Movie | Kind::Tv | Kind::Anime => s.is_empty(),
            Kind::Youtube => {
                s.len() == 11
                    && s.bytes()
                        .all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
            }
            Kind::Vimeo => !s.is_empty() && s.len() <= 15 && s.bytes().all(|c| c.is_ascii_digit()),
            Kind::Local => s.is_empty() && !self.title.is_empty(),
            _ => {
                s.len() < 4096
                    && s.starts_with("https://")
                    && s.parse::<axum::http::Uri>().is_ok_and(|u| {
                        u.host().is_some() && !u.authority().unwrap().as_str().contains('@')
                    })
            }
        }
    }
}
impl Playback {
    pub fn expected(&self, now: u64) -> f64 {
        self.position
            + if self.playing {
                now.saturating_sub(self.timestamp) as f64 / 1000.
            } else {
                0.
            }
    }
    pub fn update(&mut self, input: Input, now: u64) -> Check<Option<bool>> {
        use Input::*;
        let changed = matches!(input, MediaChanged { .. });
        let (rev, pos, playing) = match input {
            MediaChanged { revision, media } => {
                if !media.valid() {
                    return Err("Invalid media");
                }
                if self.media.as_ref() == Some(&media) {
                    return Ok(None);
                }
                if revision != self.revision {
                    return Err("Stale revision");
                }
                self.media = Some(media);
                (revision, 0., false)
            }
            PlaybackPlay { revision, position } => (revision, position, true),
            PlaybackPause { revision, position } => (revision, position, false),
            PlaybackProgress { revision, position } => (revision, position, self.playing),
            _ => return Err("Unexpected event"),
        };
        if self.media.is_none() || !(0.0..=604800.).contains(&pos) {
            return Err("Invalid position");
        }
        if rev != self.revision {
            return Err("Stale revision");
        }
        let delta = (pos - self.expected(now)).abs();

        if !changed && self.playing == playing && delta < 1.5 {
            return Ok(None);
        }
        self.position = pos;
        self.timestamp = now;
        self.playing = playing;
        self.revision += 1;
        Ok(Some(changed || delta > 3.))
    }
}
