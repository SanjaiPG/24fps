import { useRef, useState, type CSSProperties } from "react";
import {
  Users,
  UserPlus,
  GripVertical,
  GripHorizontal,
  RotateCcw,
} from "lucide-react";
import { Movie, type Session } from "./Movie";
import { normalMix, type Mix } from "./ParticipantVolume";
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
  onStatus,
}: {
  s: Session;
  layout: number;
  quality: string;
  choose: (m: string) => void;
  invite: () => void;
  file?: File;
  setFile: (f: File) => void;
  onStatus: (status: string) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [width, size] = useState(Number(localStorage.rail) || 24);
  const [height, tall] = useState(Number(localStorage.screenHeight) || 0);
  const [mixes, setMixes] = useState<Record<string, Mix>>({});
  const [reset, key] = useState(0);
  const r = s.room!,
    mePerson = r.participants.find((p) => p.id === s.me),
    myName = mePerson?.name || sessionStorage.displayName || "You",
    people = r.participants.filter((p) => p.id !== s.me),
    onlineCount = r.participants.filter((p) => p.online).length;

  function resize(x: number) {
    const n = Math.max(14, Math.min(50, Math.round(x)));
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

  return (
    <div ref={stage} className={"stage layout" + layout} style={vars}>
      <div className="cinema">
        <Movie
          session={s}
          choose={choose}
          quality={quality}
          file={file}
          setFile={setFile}
          onStatus={onStatus}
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
            mic={!!mePerson?.mic}
            tone={0}
            label={myName}
            name={
              myName +
              " · You" +
              (r.host === s.me && myName !== "Host" ? " · Host" : "")
            }
            online={s.status === "Connected"}
            onRename={s.rename}
          />
          {people.map((person, idx) => {
            const peer = s.call.peers.get(person.id);
            return (
              <Tile
                key={person.id}
                mix={mixes[person.id] ?? normalMix}
                changeMix={(next) => setMixes((all) => ({ ...all, [person.id]: next }))}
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
                mic={person.mic}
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
        </div>
      </aside>
    </div>
  );
}
