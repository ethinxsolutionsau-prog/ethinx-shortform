import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const params = new URLSearchParams(rawBody);
    const verifyBody = "cmd=_notify-validate&" + rawBody;
    let verification: string;
    try {
      const response = await fetch("https://ipnpb.paypal.com/cgi-bin/webscr", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: verifyBody,
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return NextResponse.json({ error: "PayPal verification unavailable" }, { status: 503 });
      verification = (await response.text()).trim();
    } catch {
      return NextResponse.json({ error: "PayPal verification unavailable" }, { status: 503 });
    }
    if (verification !== "VERIFIED") {
      return NextResponse.json({ error: "PayPal did not verify the notification" }, { status: 400 });
    }
    if (params.get("test_ipn") === "1" || params.get("payment_status") !== "Completed") {
      return NextResponse.json({ ok: true, ignored: true });
    }
    const verified = true;

    const custom = params.get("custom") || params.get("item_number") || "";
    const txn_id = params.get("txn_id") || "";
    const mc_gross = params.get("mc_gross") || params.get("payment_gross") || "";
    const payment_status = params.get("payment_status") || "";
    const payer_email = params.get("payer_email") || "";
    const slug = custom;
    if (!slug || !txn_id) {
      return NextResponse.json({ error: "Payment reference missing" }, { status: 400 });
    }


    // Find funnel by slug in sales_page_url
    let business_name = slug;
    if (slug) {
      const rows:any = await prisma.$queryRawUnsafe(`SELECT business_name FROM video_closer_funnel WHERE sales_page_url LIKE $1 LIMIT 1`, `%${slug}%`);
      if (rows && rows.length>0) business_name = rows[0].business_name;
    }

    // Update postgres
    if (business_name) {
      await prisma.$executeRawUnsafe(
        `UPDATE video_closer_funnel SET payment_status=$1, mc_gross=$2, txn_id=$3, updated_at=NOW() WHERE business_name=$4 OR sales_page_url LIKE $5`,
        verified ? "paid" : payment_status || "pending",
        mc_gross,
        txn_id,
        business_name,
        `%${slug}%`
      );
    }

    // Update Sheet (mock CSV)
    try {
      const fs = await import("fs");
      const sheetPath = "/opt/ethinx/runtime/n8n_workflow_video_closer_mock_sheet.csv";
      if (fs.existsSync(sheetPath)) {
        let content = fs.readFileSync(sheetPath, "utf8");
        let lines = content.split("\n");
        const headers = lines[0].split(",").map(h=>h.replace(/^"|"$/g,'').trim());
        const idxName = headers.indexOf("business_name");
        const idxPayment = headers.indexOf("payment_status");
        const idxGross = headers.indexOf("mc_gross");
        const idxTxn = headers.indexOf("txn_id");
        // Add columns if missing
        if (idxGross===-1 || idxTxn===-1) {
          // Add new headers if not exists
          if (idxGross===-1) headers.push("mc_gross");
          if (idxTxn===-1) headers.push("txn_id");
          lines[0] = headers.map(h=>`"${h}"`).join(",");
          // Pad existing rows
          for(let i=1;i<lines.length;i++){
            if(!lines[i]) continue;
            const parts = lines[i].split('","');
            while(parts.length < headers.length) parts.push('""');
            lines[i]=parts.join('","');
            if(!lines[i].startsWith('"')) lines[i]='"'+lines[i];
            if(!lines[i].endsWith('"')) lines[i]=lines[i]+'"';
          }
        }
        const newIdxPayment = headers.indexOf("payment_status");
        const newIdxGross = headers.indexOf("mc_gross");
        const newIdxTxn = headers.indexOf("txn_id");
        for(let i=1;i<lines.length;i++){
          if(!lines[i]) continue;
          // parse respecting quotes
          const parts:string[]=[];
          let cur=""; let inQ=false;
          const l=lines[i];
          for(let j=0;j<l.length;j++){
            const c=l[j];
            if(c==='"'){
              if(inQ && l[j+1]==='"'){cur+='"'; j++;}
              else inQ=!inQ;
            } else if(c===',' && !inQ){ parts.push(cur); cur=""; }
            else cur+=c;
          }
          parts.push(cur);
          if(parts[idxName]===business_name || (slug && lines[i].includes(slug))){
            parts[newIdxPayment]= verified ? "paid" : payment_status;
            if(newIdxGross>=0) parts[newIdxGross]=mc_gross;
            if(newIdxTxn>=0) parts[newIdxTxn]=txn_id;
            // rebuild
            lines[i]=parts.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(",");
            break;
          }
        }
        fs.writeFileSync(sheetPath, lines.join("\n"));
      }
    } catch(e){ console.error("sheet update fail", e); }

    // Gotify alert
    try {
      const gotifyToken = process.env.ETHINX_GOTIFY_APP_TOKEN || process.env.GOTIFY_TOKEN;
      const gotifyUrl = process.env.GOTIFY_URL || "http://127.0.0.1:8091/message";
      if (gotifyToken) await fetch(`${gotifyUrl}?token=${gotifyToken}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "PayPal IPN - Video Closer", message: `Payment ${verified?"VERIFIED":"UNVERIFIED"} for ${business_name} slug=${slug} mc_gross=${mc_gross} txn_id=${txn_id} status=${payment_status}`, priority: 8 }),
      }).catch(()=>{});
    } catch(e){}

    // Trigger n8n webhook /webhook/production-paypal
    try {
      await fetch("http://localhost:5678/webhook/production-paypal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ business_name, slug, txn_id, mc_gross, payment_status: verified?"paid":payment_status, payer_email, verified }),
      }).catch(()=>{});
      // Also try host.docker.internal
      await fetch("http://host.docker.internal:5678/webhook/production-paypal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ business_name, slug, txn_id, mc_gross, payment_status: verified?"paid":payment_status, payer_email, verified }),
      }).catch(()=>{});
    } catch(e){}

    return NextResponse.json({ ok:true, verified, business_name, slug, txn_id, mc_gross });
  } catch(e:any){
    return NextResponse.json({ error:e.message }, {status:500});
  }
}

export async function GET() {
  return NextResponse.json({ ok:true, endpoint:"PayPal IPN listener active", verify:"https://ipnpb.paypal.com/cgi-bin/webscr" });
}
