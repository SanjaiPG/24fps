import { useRef, useState, type CSSProperties } from "react";
import {
  Users,
  UserPlus,
  GripVertical,
  GripHorizontal,
  RotateCcw,
} from "lucide-react";
import { Movie, type Session } from "./Movie";
import { Tile } from "./Tile";

const empty = new MediaStream();

export function Stage({
  s,
  layout,
  quality,
  choose,
  invite,
  file,
  setFile,
}: {
  s: Session;
  layout: number;
  quality: string;
  choose: (m: string) => void;
  invite: () => void;
  file?: File;
  setFile: (f: File) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [width, size] = useState(Number(localStorage.rail) || 24);
  const [height, tall] = useState(Number(localStorage.screenHeight) || 0);
  const [reset, key] = useState(0);
  const r = s.room!,
    people = r.participants.filter((p) => p.id !== s.me),
    onlineCount = r.participants.filter((p) => p.online).length;

  function resize(x: number) {
    const n = Math.max(16, Math.min(56, Math.round(x)));
    size(n);
    localStorage.rail = String(n);
  }

  function change(y: number) {
    const n = Math.max(185, Math.min(innerHeight * 1.4, Math.round(y)));
    tall(n);
    localStorage.screenHeight = String(n);
  }

  const vars = {
    "--rail": width + "%",
    ...(height ? { "--height": height + "px" } : {}),
  } as CSSProperties;

  const openSeats = Math.max(0, 6 - r.participants.length);

  return (
    <div ref={stage} className={"stage layout" + layout} style={vars}>
      <div className="cinema">
        <Movie
          session={s}
          choose={choose}
          quality={quality}
          file={file}
          setFile={setFile}
        />
        <button
          title="Resize screen height"
          className="divider bottom"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              change(
                e.clientY -
                  stage
                    .current!.querySelector(".screen")!
                    .getBoundingClientRect().top,
              );
          }}
          onKeyDown={(e) => {
            if (["ArrowUp", "ArrowDown"].includes(e.key)) {
              e.preventDefault();
              change(
                stage.current!.querySelector(".screen")!.clientHeight +
                  (e.key === "ArrowUp" ? -15 : 15),
              );
            }
          }}
        >
          <GripHorizontal />
        </button>
      </div>

      <button
        title="Resize camera panel"
        className="divider side"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const rect = stage.current!.getBoundingClientRect();
          resize(
            (100 *
              (layout === 1 ? e.clientX - rect.left : rect.right - e.clientX)) /
              rect.width,
          );
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight")
            resize(
              width +
                (e.key === "ArrowLeft" ? 1 : -1) * (layout === 1 ? -1 : 1),
            );
        }}
      >
        <GripVertical />
      </button>

      <aside className="balcony">
        <div className="row audience">
          <Users />
          People <small>{onlineCount} / 6</small>
          <div className="seatPips" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span
                key={i}
                className={"seatPipDot" + (i < onlineCount ? " filled" : "")}
              />
            ))}
          </div>
          <span className="grow" />
          <button
            title="Reset layout"
            onClick={() => {
              resize(24);
              tall(0);
              localStorage.removeItem("screenHeight");
              key(reset + 1);
            }}
          >
            <RotateCcw />
          </button>
        </div>
        <div className="tiles" key={reset}>
          <Tile
            stream={s.call.local}
            local
            tone={0}
            label={sessionStorage.displayName || "You"}
            name={
              (sessionStorage.displayName || "You") +
              " · You" +
              (r.host === s.me && sessionStorage.displayName !== "Host"
                ? " · Host"
                : "")
            }
            online={s.status === "Connected"}
          />
          {people.map((person, idx) => {
            const peer = s.call.peers.get(person.id);
            return (
              <Tile
                key={person.id}
                stream={peer?.remote ?? empty}
                tone={(idx + 1) % 6}
                label={person.name}
                name={
                  person.name +
                  (person.id === r.host ? " · Host" : "") +
                  " · " +
                  (person.online
                    ? (peer?.pc?.connectionState ?? "connecting")
                    : "away")
                }
                online={person.online}
              />
            );
          })}
          {r.participants.length < 6 && (
            <button className="inviteTile" onClick={invite}>
              <UserPlus />
              Invite friends
            </button>
          )}
          {openSeats > 1 && (
            <div className="ghostSeats" aria-hidden="true">
              {Array.from({ length: Math.min(openSeats - 1, 4) }).map((_, i) => (
                <div className="ghostSeatRow" key={i}>
                  <span>
                    Seat {String(r.participants.length + i + 2).padStart(2, "0")}
                  </span>
                  <span>Open</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
