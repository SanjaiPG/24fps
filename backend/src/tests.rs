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
