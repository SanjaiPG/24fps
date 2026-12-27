use std::env;
pub enum TurnAuth {
    Static { username: String, password: String },
    Temporary(String),
}

pub struct TurnConfig {
    pub urls: Vec<String>,
    pub auth: TurnAuth,
}

impl TurnConfig {
    fn load() -> Option<Self> {
        let read = |key| env::var(key).ok().filter(|s| !s.trim().is_empty());
        let values = [
            read("TURN_URL"),
            read("TURN_USERNAME"),
            read("TURN_PASSWORD"),
            read("TURN_SECRET"),
        ];
        if values.iter().all(Option::is_none) {
            return None;
        }
        Self::parse(values).or_else(|| {
            tracing::warn!("Invalid TURN configuration. Check URL and select one credential mode. Using STUN only.");
            None
        })
    }

    pub fn parse([url, user, password, secret]: [Option<String>; 4]) -> Option<Self> {
        let url = url?;
        let url = url.trim();
        let (scheme, rest) = url.split_once(':')?;
        let (host, query) = rest.split_once('?').unwrap_or((rest, ""));
        let address = host.parse::<axum::http::uri::Authority>().ok()?;
        if host.contains('@')
            || address.host().is_empty()
            || (host != address.host() && address.port_u16().unwrap_or(0) == 0)
        {
            return None;
        }
        let urls = match (scheme, query) {
            ("turn", "") => vec![
                format!("turn:{host}?transport=udp"),
                format!("turn:{host}?transport=tcp"),
            ],
            ("turn", "transport=udp" | "transport=tcp") | ("turns", "" | "transport=tcp") => {
                vec![url.to_owned()]
            }
            _ => return None,
        };
        let auth = match (user, password, secret) {
            (Some(username), Some(password), None) => TurnAuth::Static { username, password },
            (None, None, Some(key)) if key.len() >= 32 => TurnAuth::Temporary(key),
            _ => return None,
        };
        Some(Self { urls, auth })
    }
}

pub struct Config {
    pub bind: String,
    pub origins: Vec<String>,
    pub ttl: u64,
    pub turn: Option<TurnConfig>,
}
impl Config {
    pub fn load() -> Self {
        Self {
            bind: env::var("BIND").unwrap_or("127.0.0.1:3000".into()),
            origins: env::var("ORIGINS")
                .unwrap_or("http://localhost:5173,http://localhost:3000".into())
                .split(',')
                .map(|s| s.trim().to_owned())
                .collect(),
            ttl: env::var("ROOM_TTL_SECONDS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(21600),
            turn: TurnConfig::load(),
        }
    }
}
