use std::env;
pub struct Config {
    pub bind: String,
    pub origins: Vec<String>,
    pub ttl: u64,
    pub turn: Option<(String, String)>,
}
impl Config {
    pub fn load() -> Self {
        let turn = env::var("TURN_URL")
            .ok()
            .zip(env::var("TURN_SECRET").ok())
            .filter(|(url, key)| {
                (url.starts_with("turns:") || url.starts_with("turn:")) && key.len() >= 32
            });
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
            turn,
        }
    }
}
