import { useState } from "react";
import type { Call } from "../services/call";

export function RelaySettings({ call }: { call: Call }) {
  const [error, warn] = useState("");
  return (
    <details>
      <summary className="settingsRow cursor-pointer">
        <span className="settingsMeta">
          <strong>
            ExpressTURN {call.hasPersonalRelay ? "· configured" : ""}
          </strong>
          <small>
            {call.only
              ? "Turn off STUN only to use a relay"
              : "Optional camera and microphone relay for this session"}
          </small>
        </span>
      </summary>
      <form
        className="grid gap-3 p-3"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const url = String(data.get("server"))
            .trim()
            .replace(/\?transport=(tcp|udp)$/i, "");
          const username = String(data.get("username")).trim();
          const credential = String(data.get("password"));
          if (
            !/^turn:[a-z0-9-]+(?:\.[a-z0-9-]+)*\.expressturn\.com:3478$/i.test(
              url,
            ) ||
            !username ||
            !credential.trim()
          ) {
            warn(
              "Enter the ExpressTURN address in the format turn:host.expressturn.com:3478 and both credentials.",
            );
            return;
          }
          warn("");
          call.setPersonalRelay({
            urls: [url + "?transport=udp", url + "?transport=tcp"],
            username,
            credential,
          });
          form.reset();
        }}
      >
        <small>
          Use your TURN credentials, never your account password. Only this
          browser uses them. Leaving the room clears them.
        </small>
        <input
          aria-label="TURN URL"
          name="server"
          required
          placeholder="turn:host.expressturn.com:3478"
        />
        <input
          aria-label="TURN username"
          name="username"
          required
          placeholder="TURN username"
        />
        <input
          aria-label="TURN password"
          name="password"
          type="password"
          required
          autoComplete="new-password"
          placeholder="TURN password"
        />
        {error && <small role="alert">{error}</small>}
        <button className="primary" disabled={call.only}>
          Apply and reconnect
        </button>
        {call.hasPersonalRelay && (
          <button type="button" onClick={() => call.setPersonalRelay(null)}>
            Remove relay
          </button>
        )}
      </form>
    </details>
  );
}
