use crate::config::{TurnAuth, TurnConfig};
use crate::{errors::Check, models::*};
use base64::{Engine, engine::general_purpose::STANDARD};
use hmac::{Hmac, Mac};
use uuid::Uuid;
pub fn credentials(settings: &Option<TurnConfig>, id: Uuid, expires: u64) -> Option<Turn> {
    let config = settings.as_ref()?;
    let urls = config.urls.clone();
    let key = match &config.auth {
        TurnAuth::Static { username, password } => {
            return Some(Turn {
                urls,
                username: username.clone(),
                credential: password.clone(),
            });
        }
        TurnAuth::Temporary(key) => key,
    };
    let username = format!("{}:{}", expires.div_ceil(1000), id);
    let mut mac = Hmac::<sha1::Sha1>::new_from_slice(key.as_bytes()).ok()?;
    mac.update(username.as_bytes());
    Some(Turn {
        urls,
        username,
        credential: STANDARD.encode(mac.finalize().into_bytes()),
    })
}
pub fn signal(input: Input, peer: Uuid) -> Check<Output<'static>> {
    let valid = |s: &str| s.starts_with("v=0") && s.contains("\nm=") && s.len() < 48000;
    match input {
        Input::WebrtcOffer { sdp, .. } if valid(&sdp) => Ok(Output::WebrtcOffer { sdp, peer }),
        Input::WebrtcAnswer { sdp, .. } if valid(&sdp) => Ok(Output::WebrtcAnswer { sdp, peer }),
        Input::IceCandidate { candidate: c, .. }
            if c.candidate.starts_with("candidate:")
                && c.candidate.len() < 2048
                && (c.sdp_mid.is_some() || c.sdp_m_line_index.is_some())
                && [&c.sdp_mid, &c.username_fragment]
                    .iter()
                    .all(|x| x.as_ref().is_none_or(|v| v.len() < 256)) =>
        {
            Ok(Output::IceCandidate { candidate: c, peer })
        }
        Input::CallReady { .. } => Ok(Output::CallReady { peer }),
        _ => Err("Invalid signal"),
    }
}
