import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MessageCircle, Reply, Send, X } from "lucide-react";
import type { Session } from "./Movie";
import "./chat.css";

const time = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

export function Chat({ session }: { session: Session }) {
  const { messages, me, status, send } = session;
  const [open, toggle] = useState(false);
  const [draft, type] = useState("");
  const [target, reply] = useState<string | null>(null);
  const [seen, read] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const bottom = useRef(true);
  const last = messages.at(-1);
  const unread = messages
    .slice(messages.findIndex((m) => m.id === seen) + 1)
    .filter((m) => m.sender !== me).length;
  const index = new Map(messages.map((m) => [m.id, m]));
  const parent = target ? index.get(target) : undefined;
  const connected = status === "Connected";

  useLayoutEffect(() => {
    const el = log.current;
    if (open && el && (bottom.current || last?.sender === me)) {
      el.scrollTop = el.scrollHeight;
    }
  }, [last, me, open, target]);

  function close() {
    read(last?.id);
    toggle(false);
    trigger.current?.focus();
  }

  return (
    <>
      <button
        ref={trigger}
        className="chatTrigger"
        title="Room chat"
        aria-label="Room chat"
        aria-expanded={open}
        onClick={() => {
          if (open) close();
          else {
            bottom.current = true;
            toggle(true);
          }
        }}
      >
        <MessageCircle />
        {!open && unread > 0 && <sup>{unread}</sup>}
      </button>
      {open &&
        createPortal(
          <section
            aria-label="Room chat"
            className="roomChat"
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
            }}
          >
            <header>
              <MessageCircle size={18} />
              <strong>Room chat</strong>
              <button aria-label="Close chat" onClick={close}>
                <X size={17} />
              </button>
            </header>
            <div
              ref={log}
              role="log"
              aria-label="Messages"
              onScroll={(e) => {
                const el = e.currentTarget;
                bottom.current =
                  el.scrollHeight - el.scrollTop - el.clientHeight < 36;
              }}
            >
              {!messages.length && (
                <div className="chatEmpty">
                  <MessageCircle size={28} />
                  <strong>Start the conversation</strong>
                  <small>Everyone in this room can see your messages.</small>
                </div>
              )}
              {messages.map((m) => {
                const original = m.reply_to ? index.get(m.reply_to) : undefined;
                return (
                  <article key={m.id} id={"chat-" + m.id} tabIndex={-1}>
                    <div className="chatMeta">
                      <strong>{m.sender === me ? "You" : m.name}</strong>
                      <time>{time.format(m.at)}</time>
                      <button
                        title="Reply"
                        aria-label={"Reply to " + m.name}
                        onClick={() => {
                          reply(m.id);
                          input.current?.focus();
                        }}
                      >
                        <Reply size={16} />
                      </button>
                    </div>
                    {m.reply_to && (
                      <button
                        className="chatQuote"
                        disabled={!original}
                        onClick={() => {
                          const el = document.getElementById(
                            "chat-" + m.reply_to,
                          );
                          el?.focus({ preventScroll: true });
                          el?.scrollIntoView({ block: "nearest" });
                        }}
                      >
                        {original ? (
                          <>
                            <b>{original.name}</b> {original.text}
                          </>
                        ) : (
                          "Earlier message unavailable"
                        )}
                      </button>
                    )}
                    <p dir="auto">{m.text}</p>
                  </article>
                );
              })}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim() || !connected || (target && !parent)) return;
                send({
                  type: "CHAT_SEND",
                  text: draft.trim(),
                  reply_to: target,
                });
                type("");
                reply(null);
                bottom.current = true;
                input.current?.focus();
              }}
            >
              {target && (
                <div className="chatReply">
                  <div>
                    {parent ? (
                      <>
                        <b>Replying to {parent.name}</b>
                        <div>{parent.text}</div>
                      </>
                    ) : (
                      "Earlier message unavailable"
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Cancel reply"
                    onClick={() => {
                      reply(null);
                      input.current?.focus();
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
              <div className="chatCompose">
                <input
                  autoFocus
                  aria-label="Chat message"
                  placeholder={
                    connected ? "Message the room…" : "Reconnecting…"
                  }
                  maxLength={500}
                  value={draft}
                  onChange={(e) => type(e.target.value)}
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled={
                    !connected || !draft.trim() || !!(target && !parent)
                  }
                >
                  <Send size={16} />
                </button>
              </div>
            </form>
          </section>,
          document.body,
        )}
    </>
  );
}
