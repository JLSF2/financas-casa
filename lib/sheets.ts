import { JWT } from "google-auth-library";

const API = "https://sheets.googleapis.com/v4/spreadsheets";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

let client: JWT | null = null;
function auth(): JWT {
  if (!client) {
    client = new JWT({
      email: env("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
      key: env("GOOGLE_PRIVATE_KEY").replace(/\\n/g, "\n"),
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
  }
  return client;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token } = await auth().getAccessToken();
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
