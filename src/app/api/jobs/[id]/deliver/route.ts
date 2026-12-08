import { NextRequest, NextResponse } from "next/server";
import { deliveryUrl } from "@/lib/services/downloadToken";
import { createDelivery, getDeliveryPath } from "@/lib/services/delivery";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const downloadUrl = deliveryUrl(params.id);
    if (!downloadUrl) return NextResponse.json({ error: "Delivery is unavailable" }, { status: 503 });
    const existing = await getDeliveryPath(params.id);
    if (!existing?.exists) await createDelivery(params.id);
    return NextResponse.json({ ok: true, downloadUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
