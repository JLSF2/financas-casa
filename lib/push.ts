import * as webpush from "web-push";
import { appendValues, batchUpdate, getValues, sheetIdByTitle } from "./sheets";
import { ensureSheet, getConfig, q, setConfig } from "./store";
import { nowStamp } from "./dates";

export const SHEET_SUBS = "Notificações";
const HEAD = ["Endpoint", "Assinatura", "Quem", "Criado em"];

/** Chaves VAPID: usa as variáveis de ambiente ou gera uma vez e guarda na aba Config. */
export async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  const cfg = await getConfig();
  if (cfg["vapid_public"] && cfg["vapid_private"]) return { publicKey: cfg["vapid_public"], privateKey: cfg["vapid_private"] };
  const k = webpush.generateVAPIDKeys();
  await setConfig("vapid_public", k.publicKey, "Chave pública das notificações (gerada pelo app)");
  await setConfig("vapid_private", k.privateKey, "Chave privada das notificações (não compartilhe)");
  return k;
}

async function configure() {
  const k = await vapidKeys();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? (host ? `https://${host}` : "mailto:financas@example.com"), k.publicKey, k.privateKey);
}

type Sub = { row: number; endpoint: string; json: string; who: string };

async function listSubs(): Promise<Sub[]> {
  await ensureSheet(SHEET_SUBS, HEAD);
  const rows = await getValues(`${q(SHEET_SUBS)}!A2:C`);
  return rows.map((r, i) => ({ row: i + 2, endpoint: String(r[0] ?? ""), json: String(r[1] ?? ""), who: String(r[2] ?? "") }))
    .filter((s) => s.endpoint && s.json);
}

export async function saveSub(sub: { endpoint: string }, who: string) {
  const subs = await listSubs();
  if (subs.some((s) => s.endpoint === sub.endpoint)) return;
  await appendValues(`${q(SHEET_SUBS)}!A:D`, [[sub.endpoint, JSON.stringify(sub), who, nowStamp()]]);
}

async function deleteRows(rows: number[]) {
  if (!rows.length) return;
  const sheetId = await sheetIdByTitle(SHEET_SUBS);
  await batchUpdate(
    [...rows].sort((a, b) => b - a).map((r) => ({
      deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: r - 1, endIndex: r } },
    })),
  );
}

export async function removeSub(endpoint: string) {
  const subs = await listSubs();
  await deleteRows(subs.filter((s) => s.endpoint === endpoint).map((s) => s.row));
}

export async function sendToAll(payload: { title: string; body: string; url?: string }) {
  return sendTo(null, payload);
}

/** Envia para os celulares de uma pessoa (ou de todos, se `who` for null ou ela não tiver celular cadastrado). */
export async function sendTo(who: string | null, payload: { title: string; body: string; url?: string }) {
  await configure();
  const all = await listSubs();
  const mine = who ? all.filter((s) => s.who.toLowerCase() === who.toLowerCase()) : [];
  const subs = mine.length ? mine : all;
  const dead: number[] = [];
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(JSON.parse(s.json), JSON.stringify(payload), { TTL: 60 * 60 * 24 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) dead.push(s.row);
      else console.error("push falhou", code, String(e).slice(0, 200));
    }
  }));
  await deleteRows(dead);
  return { sent, removed: dead.length, total: subs.length };
}
