use crate::{models::Input::*, playback::*, rooms::Room};
use tokio::sync::mpsc::channel;
use uuid::Uuid;
#[test]
fn reservation_and_transfer() {
    let (mut r, key) = Room::new(1, 500);
    let (tx, _) = channel(20);
    let guest = Uuid::new_v4();
    let host = Uuid::new_v4();
    r.join("Guest".into(), None, guest, tx.clone(), 2, &None)
        .unwrap();
    for _ in 2..crate::rooms::LIMIT {
        r.join("Extra".into(), None, Uuid::new_v4(), tx.clone(), 2, &None)
            .unwrap();
    }
    assert!(
        r.join("Third".into(), None, Uuid::new_v4(), tx.clone(), 2, &None)
            .is_err()
    );
    assert!(
        r.handle(
            guest,
            MediaChanged {
                revision: 0,
                media: Media {
                    id: 42,
                    title: String::new(),
                    source: String::new(),
                    kind: Kind::Movie,
                    season: 1,
                    episode: 1
                }
            },
            3
        )
        .is_err()
    );
    r.join("Host".into(), Some(key), host, tx, 3, &None)
        .unwrap();
    r.leave(host, 4, false);
    r.prune(120005);
    assert!(
        r.handle(
            guest,
            MediaChanged {
                revision: 0,
                media: Media {
                    id: 42,
                    title: String::new(),
                    source: String::new(),
                    kind: Kind::Movie,
                    season: 1,
                    episode: 1
                }
            },
            120006
        )
        .is_ok()
    );
    assert!(r.handle(host, PlaybackSync, 120007).is_err());
}
#[test]
fn projection_and_duplicates() {
    let mut p = Playback::default();
    p.update(
        MediaChanged {
            revision: 0,
            media: Media {
                id: 42,
                title: String::new(),
                source: String::new(),
                kind: Kind::Movie,
                season: 1,
                episode: 1,
            },
        },
        10,
    )
    .unwrap();
    p.update(
        PlaybackPlay {
            revision: 1,
            position: 1.,
        },
        1000,
    )
    .unwrap();
    assert_eq!(p.expected(4000), 4.);
    assert_eq!(
        p.update(
            PlaybackProgress {
                revision: 2,
                position: 4.
            },
            4000
        ),
        Ok(None)
    );
    assert!(
        p.update(
            PlaybackPause {
                revision: 1,
                position: 4.
            },
            4000
        )
        .is_err()
    );
    assert_eq!(p.revision, 2);
    p.update(
        PlaybackPause {
            revision: 2,
            position: 4.,
        },
        4000,
    )
    .unwrap();
    assert_eq!(p.expected(9000), 4.);
}

#[test]
fn relay_authentication_modes() {
    use crate::{config::TurnConfig, signaling::credentials};
    let url = Some("turn:relay.example.org:3478".to_owned());
    let user = Some("test-user".into());
    let pass = Some("test-password".into());
    let secret = Some("x".repeat(32));
    let config = TurnConfig::parse([url.clone(), user.clone(), pass.clone(), None]);
    let turn = credentials(&config, Uuid::nil(), 5000).unwrap();
    assert_eq!(
        turn.urls,
        [
            "turn:relay.example.org:3478?transport=udp",
            "turn:relay.example.org:3478?transport=tcp"
        ]
    );
    assert_eq!(turn.username, "test-user");
    assert_eq!(turn.credential, "test-password");
    let (mut room, token) = Room::new(1, 500);
    for token in [Some(token), None] {
        let (tx, mut rx) = channel(10);
        room.join("Member".into(), token, Uuid::new_v4(), tx, 2, &config)
            .unwrap();
        let joined: serde_json::Value = serde_json::from_str(&rx.try_recv().unwrap()).unwrap();
        assert_eq!(joined["type"], "JOINED");
        assert_eq!(joined["turn"], serde_json::to_value(&turn).unwrap());
        assert!(!rx.try_recv().unwrap().contains("test-password"));
    }
    assert!(TurnConfig::parse([url.clone(), user.clone(), None, None]).is_none());
    assert!(TurnConfig::parse([url, user.clone(), pass.clone(), secret.clone()]).is_none());
    assert!(
        TurnConfig::parse([Some("https://invalid.example".into()), user, pass, None]).is_none()
    );
    let tls = "turns:relay.example.org:443?transport=tcp";
    let config = TurnConfig::parse([Some(tls.into()), None, None, secret]);
    let temporary = credentials(&config, Uuid::nil(), 5000).unwrap();
    assert_eq!(temporary.urls, [tls]);
    assert_eq!(temporary.username, format!("5:{}", Uuid::nil()));
    assert_ne!(temporary.credential, "x".repeat(32));
}
