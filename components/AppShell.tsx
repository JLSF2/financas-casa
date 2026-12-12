"use client";
import { useEffect, useState } from "react";
import { flushPending, getPending } from "./offline";

export default function AppShell() {
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const refresh = () => setPending(getPending().length);
    const goOnline = () => {
      setOnline(true);
      flushPending().then(refresh);
    };
    const goOffline = () => setOnline(false);
    setOnline(navigator.onLine);
    refresh();
    flushPending().then(refresh);
    window.addEventListener("pending-changed", refresh);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("pending-changed", refresh);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (online && pending === 0) return null;
  return (
    <div className="banner" role="status">
      {!online && "Sem internet. "}
      {pending > 0 &&
        `${pending} lançamento${pending > 1 ? "s" : ""} aguardando envio${online ? "..." : ". Serão enviados quando a conexão voltar."}`}
    </div>
  );
}
