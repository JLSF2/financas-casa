export const COOKIE = "casa_auth";

// O cookie guarda um hash do PIN; trocar o APP_PIN desloga todo mundo.
export async function tokenFor(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`casa-financas:${pin}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function expectedToken(): Promise<string | null> {
  const pin = process.env.APP_PIN;
  return pin ? tokenFor(pin) : null;
}
