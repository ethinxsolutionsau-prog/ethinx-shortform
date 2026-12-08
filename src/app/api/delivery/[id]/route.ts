import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import type { NextRequest } from "next/server";
import { getDeliveryPath } from "@/lib/services/delivery";
import { validDownload } from "@/lib/services/downloadToken";

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const expires = Number(request.nextUrl.searchParams.get("expires"));
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!validDownload(params.id, expires, token)) return new Response("Download unavailable", { status: 404 });

  const delivery = await getDeliveryPath(params.id);
  if (!delivery?.exists) return new Response("Download unavailable", { status: 404 });

  const info = await stat(delivery.zipPath).catch(() => null);
  if (!info?.isFile()) return new Response("Download unavailable", { status: 404 });

  return new Response(Readable.toWeb(createReadStream(delivery.zipPath)) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(info.size),
      "Content-Disposition": 'attachment; filename="ethinx-shortform.zip"',
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
