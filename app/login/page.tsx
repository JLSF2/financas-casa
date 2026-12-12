"use client";
import { useState } from "react";

export default function Login() {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    if (res.ok) window.location.href = "/";
    else setError("PIN incorreto");
  }
  return (
    <form className="card form login" onSubmit={submit}>
      <h1>Finanças da Casa</h1>
      <label>
        PIN
        <input className="big" type="password" inputMode="numeric" autoComplete="current-password"
          value={pin} onChange={(e) => setPin(e.target.value)} autoFocus />
      </label>
      <button className="primary">Entrar</button>
      {error && <div className="error">{error}</div>}
    </form>
  );
}
