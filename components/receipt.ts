"use client";
/** Reduz a foto (máx. 1600px, JPEG) antes de enviar, para caber no limite e economizar dados. */
export async function compressImage(file: File, maxSide = 1600, quality = 0.75): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", quality));
}

export async function uploadReceipt(file: File): Promise<string> {
  const blob = await compressImage(file);
  const r = await fetch("/api/receipt", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Erro ao enviar a foto");
  return j.ref as string;
}

export const receiptUrl = (ref: string) => `/api/receipt?ref=${encodeURIComponent(ref)}`;
