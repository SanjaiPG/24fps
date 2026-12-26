use crate::{models::*, rooms::send, state::*};
use axum::extract::ws::{Message, WebSocket};
use tokio::time::{Duration, Instant, timeout};
use uuid::Uuid;

async fn write(socket: &mut WebSocket, message: Message) -> bool {
    matches!(
        timeout(Duration::from_secs(5), socket.send(message)).await,
        Ok(Ok(()))
    )
}

pub async fn run(app: App, id: Uuid, mut socket: WebSocket) {
    let conn = Uuid::new_v4();
    let mut stop = app.stop.subscribe();
    let (tx, mut rx) = tokio::sync::mpsc::channel::<String>(128);
    let mut joined = false;
    let mut explicit = false;
    let started = Instant::now();
    let mut last = started;
    let mut window = last;
    let mut count = 0;
    let mut tick = tokio::time::interval(Duration::from_secs(5));
    tick.tick().await;
    loop {
        let msg = tokio::select! {
            _ = stop.changed() => break,
            _ = tick.tick() => {
                if (!joined && started.elapsed().as_secs()>8) || last.elapsed().as_secs()>35 {break}
                if joined && !app.rooms.lock().unwrap().contains_key(&id){break}
                if !write(&mut socket,Message::Ping(Default::default())).await {break}
                continue
            },
            Some(data) = rx.recv() => {
                if !write(&mut socket,Message::Text(data.into())).await {break}
                continue
            },
            msg = socket.recv() => msg,
        };
        if window.elapsed().as_secs() >= 1 {
            window = Instant::now();
            count = 0
        }
        count += 1;
        if count > 100 {
            break;
        }
        let Some(Ok(msg)) = msg else { break };
        last = Instant::now();
        let data = match msg {
            Message::Text(t) => t,
            Message::Pong(_) | Message::Ping(_) => continue,
            _ => break,
        };
        let input = serde_json::from_str::<Input>(&data);
        // Do not hold the room lock across socket I/O.
        let result = {
            let mut rooms = app.rooms.lock().unwrap();
            match (rooms.get_mut(&id), input) {
                (None, _) => Err("Room unavailable"),
                (Some(room), _) if room.expires <= now() => Err("Room expired"),
                (_, Err(_)) => Err("Invalid message"),
                (Some(r), Ok(Input::JoinRoom { name, token })) if !joined => r
                    .join(name, token, conn, tx.clone(), now(), &app.config.turn)
                    .map(|_| joined = true),
                (_, _) if !joined => Err("Join first"),
                (_, Ok(Input::LeaveRoom)) => {
                    explicit = true;
                    break;
                }
                (Some(r), Ok(input)) => r.handle(conn, input, now()),
            }
        };
        if let Err(message) = result {
            let error = Output::Error { message };
            if !joined
                || matches!(
                    message,
                    crate::errors::DENIED | "Room unavailable" | "Room expired"
                )
            {
                write(
                    &mut socket,
                    Message::Text(serde_json::to_string(&error).unwrap().into()),
                )
                .await;
                write(&mut socket, Message::Close(None)).await;
                break;
            }
            send(&tx, &error);
        }
    }
    if joined {
        let mut rooms = app.rooms.lock().unwrap();
        if let Some(r) = rooms.get_mut(&id) {
            r.leave(conn, now(), explicit);
            if r.members.is_empty() {
                rooms.remove(&id);
            }
        }
    }
}
