"use client";

import { useState } from "react";
import { Field, Notice, buttonClass, inputClass } from "@/components/ui";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      let res: Response;
      try {
        res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
      } catch {
        setError("Could not reach CareTrack. Check that CareTrack is still running on the laptop and that this device is on the same Wi-Fi.");
        setBusy(false);
        return;
      }
      const data = await res.json().catch(() => null);
      if (!data) {
        // The server answered with an error page instead of a message.
        setError(`CareTrack ran into a problem on the laptop (error ${res.status}). Look at the window where CareTrack is running for the red error message.`);
        setBusy(false);
        return;
      }
      if (!res.ok) {
        setError(data.error ?? "Could not sign in.");
        setBusy(false);
        return;
      }
      window.location.href = data.home;
    } catch {
      setError("Something went wrong while signing in. Try again.");
      setBusy(false);
    }
  }

  return (
    <form className="mt-7 space-y-4" onSubmit={login}>
      <Field label="Username">
        <input
          className={inputClass}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
          autoFocus
          required
        />
      </Field>
      <Field label="Password">
        <div className="relative">
          <input
            className={`${inputClass} pr-16`}
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-1 right-1 rounded px-2.5 text-[13px] font-medium text-muted hover:bg-raised hover:text-ink"
            aria-pressed={show}
          >
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </Field>
      {error && <Notice kind="error">{error}</Notice>}
      <button disabled={busy} className={buttonClass("primary", "lg", "w-full")}>
        {busy ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
