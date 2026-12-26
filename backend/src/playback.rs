use crate::{errors::Check, models::Input};
use serde::{Deserialize, Serialize};
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Movie,
    Tv,
    Anime,
}
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Media {
    pub kind: Kind,
    pub id: u32,
    pub season: u16,
    pub episode: u16,
}
#[derive(Serialize, Default)]
pub struct Playback {
    pub media: Option<Media>,
    pub playing: bool,
    pub position: f64,
    pub timestamp: u64,
    pub revision: u64,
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
                if media.id == 0 || media.season == 0 || media.episode == 0 {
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
