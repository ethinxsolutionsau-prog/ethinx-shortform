import { createHmac, timingSafeEqual } from "node:crypto";

function signature(jobId: string, expires: number) {
  const secret = process.env.SHORTFORM_DOWNLOAD_SECRET;
  if (!secret || secret.length < 32) return null;
  return createHmac("sha256", secret).update(JSON.stringify([jobId, expires])).digest("hex");
}

export function deliveryUrl(jobId: string) {
  const expires = Date.now() + 24 * 60 * 60 * 1000;
  const token = signature(jobId, expires);
  return token ? `/api/delivery/${encodeURIComponent(jobId)}?expires=${expires}&token=${token}` : null;
}

export function validDownload(jobId: string, expires: number, token: string) {
  if (!Number.isSafeInteger(expires) || expires <= Date.now() || !/^[a-f0-9]{64}$/.test(token)) return false;
  const expected = signature(jobId, expires);
  return expected !== null && timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(token, "hex"));
}
