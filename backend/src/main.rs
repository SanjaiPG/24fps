mod config;
mod errors;
mod models;
mod playback;
mod rooms;
mod routes;
mod signaling;
mod state;
mod websocket;
#[tokio::main]
async fn main() {
    tracing_subscriber::fmt::init();
    let config = config::Config::load();
    let listener = tokio::net::TcpListener::bind(&config.bind)
        .await
        .expect("bind");
    tracing::info!("Listening on {}", config.bind);
    let state = state::App::new(config);
    tokio::spawn(state.clone().cleanup());
    let stop = state.stop.clone();
    axum::serve(
        listener,
        routes::router(state).into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .with_graceful_shutdown(async move {
        #[cfg(unix)]
        {
            use tokio::signal::unix::*;
            let mut term = signal(SignalKind::terminate()).unwrap();
            tokio::select! {_=term.recv()=>{},_=tokio::signal::ctrl_c()=>{}}
        }
        #[cfg(not(unix))]
        tokio::signal::ctrl_c().await.unwrap();
        stop.send_replace(true);
    })
    .await
    .unwrap();
}
#[cfg(test)]
mod tests;
