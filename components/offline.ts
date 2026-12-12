"use client";
// Fila de lançamentos feitos sem internet. Envia quando a conexão volta.
const KEY = "casa-financas:pending";

export type Pending = {
  id: string;
  date: string;
  description: string;
  category: string;
  amount: number;
  paidBy: string;
  method: string;
  installments?: number;
};

export function getPending(): Pending[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function save(list: Pending[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event("pending-changed"));
}

export function enqueue(p: Omit<Pending, "id">) {
  save([...getPending(), { ...p, id: crypto.randomUUID() }]);
}

let flushing = false;
export async function flushPending(): Promise<number> {
  if (flushing || !navigator.onLine) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const p of getPending()) {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p),
      });
      if (!res.ok) break;
      save(getPending().filter((x) => x.id !== p.id));
      sent++;
    }
  } catch {
    // continua na fila
  } finally {
    flushing = false;
  }
  return sent;
}
