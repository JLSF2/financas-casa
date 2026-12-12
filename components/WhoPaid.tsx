"use client";
import { brl } from "./format";

type P = { name: string; value: number; count: number };
const SLOTS = ["var(--series)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];

/** Quem pagou quanto no mês, a fatia de cada um e o acerto para dividir igualmente. */
export default function WhoPaid({ people }: { people: P[] }) {
  const total = people.reduce((s, p) => s + p.value, 0);
  if (!people.length) return null;
  const fair = total / people.length;

  // Acerto: quem pagou menos que a média transfere para quem pagou mais.
  const debtors = people.filter((p) => p.value < fair - 0.005).map((p) => ({ ...p, owe: fair - p.value }));
  const creditors = people.filter((p) => p.value > fair + 0.005).map((p) => ({ ...p, get: p.value - fair }));
  const transfers: { from: string; to: string; amount: number }[] = [];
  for (const d of debtors) {
    for (const c of creditors) {
      const amt = Math.min(d.owe, c.get);
      if (amt > 0.005) {
        transfers.push({ from: d.name, to: c.name, amount: amt });
        d.owe -= amt;
        c.get -= amt;
      }
    }
  }

  return (
    <section className="card">
      <h2>Quem pagou</h2>
      {total === 0 ? (
        <p className="muted">Ninguém lançou gastos neste mês.</p>
      ) : (
        <>
          <div className="share-bar" role="img"
            aria-label={people.map((p) => `${p.name} ${Math.round((p.value / total) * 100)}%`).join(", ")}>
            {people.map((p, i) =>
              p.value > 0 ? (
                <div key={p.name} className="share-seg" title={`${p.name}: ${brl(p.value)}`}
                  style={{ width: `${(p.value / total) * 100}%`, background: SLOTS[i % SLOTS.length] }} />
              ) : null,
            )}
            {people.length === 2 && <div className="share-mid" aria-hidden />}
          </div>
          {people.length === 2 && <div className="share-mid-label muted small">meio a meio</div>}

          <ul className="share-legend">
            {people.map((p, i) => (
              <li key={p.name}>
                <i className="sw" style={{ background: SLOTS[i % SLOTS.length] }} />
                <span className="share-name">{p.name}</span>
                <span className="num share-val">{brl(p.value)}</span>
                <span className="num muted share-pct">{Math.round((p.value / total) * 100)}%</span>
                <span className="muted small share-count">{p.count} lanç.</span>
              </li>
            ))}
          </ul>

          <div className="settle">
            {transfers.length === 0 ? (
              <span>✓ Está equilibrado: cada um pagou {brl(fair)}.</span>
            ) : (
              <>
                {people.length === 2 && creditors[0] && (
                  <div>
                    <strong>{creditors[0].name}</strong> pagou {brl(creditors[0].value - debtors[0].value)} a mais que{" "}
                    <strong>{debtors[0].name}</strong>.
                  </div>
                )}
                {transfers.map((t) => (
                  <div key={t.from + t.to}>
                    Para dividir igualmente, <strong>{t.from}</strong> transfere <strong>{brl(t.amount)}</strong> para{" "}
                    <strong>{t.to}</strong>.
                  </div>
                ))}
                <div className="muted small">Parte de cada um: {brl(fair)}</div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
