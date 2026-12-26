use crate::{config::Config, rooms::Room};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;
pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis() as u64
}
#[derive(Clone)]
pub struct App {
    pub config: Arc<Config>,
    pub rooms: Arc<Mutex<HashMap<Uuid, Room>>>,
    pub stop: tokio::sync::watch::Sender<bool>,
    pub limits: Arc<Mutex<HashMap<std::net::IpAddr, u32>>>,
    pub sockets: Arc<tokio::sync::Semaphore>,
}
impl App {
    pub fn new(config: Config) -> Self {
        Self {
            config: Arc::new(config),
            rooms: Default::default(),
            stop: tokio::sync::watch::channel(false).0,
            limits: Default::default(),
            sockets: Arc::new(tokio::sync::Semaphore::new(1024)),
        }
    }
    pub async fn cleanup(self) {
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            self.limits.lock().unwrap().clear();
            let t = now();
            self.rooms.lock().unwrap().retain(|_, r| {
                r.prune(t);
                t < r.expires && !r.members.is_empty()
            });
        }
    }
}
