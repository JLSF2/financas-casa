import { createPrivateKey } from "node:crypto";
import { JWT } from "google-auth-library";

const API = "https://sheets.googleapis.com/v4/spreadsheets";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

/**
 * Lê a chave privada aceitando os formatos que costumam ser colados na Vercel:
 * PEM com quebras reais ou com "\n", entre aspas, com \r\n, o JSON inteiro
 * da conta de serviço, ou tudo isso em base64.
 */
export function normalizePrivateKey(raw: string): { key: string; email?: string } {
  let v = raw.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  if (!v.includes("-----BEGIN") && !v.startsWith("{") && /^[A-Za-z0-9+/=\s]+$/.test(v)) {
    const decoded = Buffer.from(v.replace(/\s+/g, ""), "base64").toString("utf8").trim();
    if (decoded.includes("-----BEGIN") || decoded.startsWith("{")) v = decoded;
  }
  let email: string | undefined;
  if (v.startsWith("{")) {
    const json = JSON.parse(v) as { private_key?: string; client_email?: string };
    if (!json.private_key) throw new Error("GOOGLE_PRIVATE_KEY: o JSON não tem o campo private_key");
    v = json.private_key;
    email = json.client_email;
  }
  v = v.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
  const m = v.match(/-----BEGIN ([A-Z ]*PRIVATE KEY)-----([\s\S]*?)-----END \1-----/);
  if (!m) {
    throw new Error(
      "GOOGLE_PRIVATE_KEY inválida: cole o campo private_key do JSON (começa com -----BEGIN PRIVATE KEY-----)",
    );
  }
  // Remonta o PEM com linhas de 64 caracteres, descartando espaços perdidos.
  const body = m[2].replace(/[^A-Za-z0-9+/=]/g, "");
  const lines = body.match(/.{1,64}/g) ?? [];
  const key = `-----BEGIN ${m[1]}-----\n${lines.join("\n")}\n-----END ${m[1]}-----\n`;
  try {
    createPrivateKey(key);
  } catch {
    throw new Error(
      "GOOGLE_PRIVATE_KEY não pôde ser lida. Cole de novo o campo private_key do JSON inteiro, de -----BEGIN até -----END PRIVATE KEY-----",
    );
  }
  return { key, email };
}

let client: JWT | null = null;
function auth(): JWT {
  if (!client) {
    const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? env("GOOGLE_PRIVATE_KEY");
    const { key, email } = normalizePrivateKey(raw);
    client = new JWT({
      email: (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? "").trim().replace(/^"|"$/g, "") || email || env("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
      key,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
  }
  return client;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  // SHEETS_TEST_TOKEN só existe nos testes automatizados (planilha simulada).
  const token = process.env.SHEETS_TEST_TOKEN ?? (await auth().getAccessToken()).token;
  const res = await fetch(`${API}/${env("SPREADSHEET_ID")}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Google Sheets ${res.status}: ${body.slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}

type Cell = string | number | boolean;

export async function getValues(range: string): Promise<Cell[][]> {
  const q = new URLSearchParams({
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER",
  });
  const data = await call<{ values?: Cell[][] }>(
    `/values/${encodeURIComponent(range)}?${q}`,
  );
  return data.values ?? [];
}

export async function updateValues(range: string, values: Cell[][]) {
  return call(`/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, {
    method: "PUT",
    body: JSON.stringify({ values }),
  });
}

export async function batchUpdateValues(data: { range: string; values: Cell[][] }[]) {
  if (!data.length) return;
  return call(`/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }),
  });
}

export async function appendValues(range: string, values: Cell[][]) {
  const q = new URLSearchParams({
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
  });
  return call(`/values/${encodeURIComponent(range)}:append?${q}`, {
    method: "POST",
    body: JSON.stringify({ values }),
  });
}

export async function sheetTitles(): Promise<string[]> {
  const data = await call<{ sheets: { properties: { title: string } }[] }>(`?fields=sheets.properties.title`);
  return data.sheets.map((s) => s.properties.title);
}

export async function sheetIdByTitle(title: string): Promise<number> {
  const data = await call<{ sheets: { properties: { sheetId: number; title: string } }[] }>(
    `?fields=sheets.properties`,
  );
  const s = data.sheets.find((x) => x.properties.title === title);
  if (!s) throw new Error(`Aba não encontrada: ${title}`);
  return s.properties.sheetId;
}

export async function batchUpdate(requests: unknown[]) {
  return call(`:batchUpdate`, { method: "POST", body: JSON.stringify({ requests }) });
}
