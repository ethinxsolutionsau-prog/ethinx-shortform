import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function checkoutLink(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password &&
        ["checkout.dodopayments.com", "test.checkout.dodopayments.com"].includes(url.host)) {
      return url.href;
    }
  } catch {
    return null;
  }
  return null;
}

export async function GET() {
  const enabled = process.env.DODO_ENABLED === "true";
  const single = enabled ? checkoutLink(process.env.DODO_SHORTFORM_SINGLE_URL) : null;
  const four = enabled ? checkoutLink(process.env.DODO_SHORTFORM_FOUR_URL) : null;
  return NextResponse.json({ single, four });
}
