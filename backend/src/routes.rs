use crate::{rooms::Room, state::*, websocket};
use axum::{
    Json, Router,
    extract::{ConnectInfo, Path, State, WebSocketUpgrade},
    http::{HeaderMap, Method, StatusCode, header},
    response::Response,
    routing::{get, post},
};
use serde_json::{Value, json};
use std::net::SocketAddr;
use tower_http::{
    cors::CorsLayer,
    services::{ServeDir, ServeFile},
    set_header::SetResponseHeaderLayer,
};
use uuid::Uuid;
type Result<T> = std::result::Result<T, StatusCode>;
pub fn router(app: App) -> Router {
    let origins: Vec<_> = app
        .config
        .origins
        .iter()
        .map(|o| o.parse::<header::HeaderValue>().unwrap())
        .collect();
    Router::new()
        .route("/health", get(|| async { "ok" }))
        .route("/api/rooms", post(create))
        .route("/api/rooms/{id}", get(info))
        .route("/ws/{id}", get(ws))
        .fallback_service(ServeDir::new("public").fallback(ServeFile::new("public/index.html")))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            header::HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            header::HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::HeaderName::from_static("permissions-policy"),
            header::HeaderValue::from_static(
                "camera=(self), microphone=(self), display-capture=(), geolocation=()",
            ),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::CACHE_CONTROL,
            "no-store".parse::<header::HeaderValue>().unwrap(),
        ))
        .layer(
            CorsLayer::new()
                .allow_origin(origins)
                .allow_methods([Method::GET, Method::POST]),
        )
        .with_state(app)
}
fn check(app: &App, h: &HeaderMap, addr: SocketAddr, cost: u32) -> Result<()> {
    if !app
        .config
        .origins
        .iter()
        .any(|o| h.get(header::ORIGIN).is_some_and(|v| v == o.as_str()))
    {
        return Err(StatusCode::FORBIDDEN);
    }
    let mut limits = app.limits.lock().unwrap();
    let n = limits.entry(addr.ip()).or_default();
    if *n >= 120 {
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    *n += cost;
    Ok(())
}
async fn create(
    State(app): State<App>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    h: HeaderMap,
) -> Result<Json<Value>> {
    check(&app, &h, addr, 5)?;
    let mut rooms = app.rooms.lock().unwrap();
    if rooms.len() >= 2048 {
        return Err(StatusCode::SERVICE_UNAVAILABLE);
    }
    let id = Uuid::new_v4();
    let (room, token) = Room::new(now(), app.config.ttl);
    rooms.insert(id, room);
    Ok(Json(json!({"id":id,"token":token})))
}
async fn info(State(app): State<App>, Path(id): Path<Uuid>) -> Result<Json<Value>> {
    let rooms = app.rooms.lock().unwrap();
    let room = rooms
        .get(&id)
        .filter(|r| r.expires > now())
        .ok_or(StatusCode::NOT_FOUND)?;
    Ok(Json(
        json!({"id":id,"full":room.members.len()>=crate::rooms::LIMIT,"expires":room.expires}),
    ))
}
async fn ws(
    State(app): State<App>,
    Path(id): Path<Uuid>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    h: HeaderMap,
    upgrade: WebSocketUpgrade,
) -> Result<Response> {
    check(&app, &h, addr, 1)?;
    let permit = app
        .sockets
        .clone()
        .try_acquire_owned()
        .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
    Ok(upgrade
        .max_message_size(65536)
        .max_frame_size(65536)
        .on_upgrade(move |s| async move {
            websocket::run(app, id, s).await;
            drop(permit)
        }))
}
