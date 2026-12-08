import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import path from "path";
import fs from "fs";
import { createHash } from "node:crypto";
import { logAudit } from "@/lib/services/audit";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const job = await prisma.job.findUnique({ where: { id: params.id }, select: { assetPermissionConfirmed: true } });
    if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });
    const form = await req.formData();
    const files: File[] = [];
    for (const val of form.values()) {
      if (val instanceof File) files.push(val);
    }
    if (files.length === 0) return NextResponse.json({ error: "No files" }, { status: 400 });
    if (files.length > 6) return NextResponse.json({ error: "Max 6 slots" }, { status: 400 });

    const uploadRoot = path.join(process.cwd(), "uploads", params.id);
    if (!fs.existsSync(uploadRoot)) fs.mkdirSync(uploadRoot, { recursive: true });

    const saved: any[] = [];
    for (const file of files) {
      const buf = Buffer.from(await file.arrayBuffer());
      const extension = path.extname(file.name).toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 10);
      const digest = createHash("sha256").update(buf).digest("hex");
      const filename = digest + extension;
      const dest = path.join(uploadRoot, filename);
      fs.writeFileSync(dest, buf);
      const assetId = `manual-${params.id}-${filename}`;
      const sourceUrl = `/uploads/${params.id}/${filename}`;
      const type = file.type.startsWith("video") || [".mp4", ".mov", ".webm"].includes(extension) ? "video" : "image";
      const usage = job.assetPermissionConfirmed ? "approved" : "private_mockup_only";
      const asset = await prisma.asset.upsert({
        where: { id: assetId },
        update: {},
        create: {
          id: assetId,
          jobId: params.id,
          assetId,
          sourceUrl,
          type,
          usage,
          qualityScore: 0.95,
          confidenceScore: 0.95,
          localPath: dest,
          manifest: { asset_id: assetId, source_url: sourceUrl, type, usage },
          provenance: { claim: `Manual upload ${file.name}`, source_url: "manual", captured_at: new Date().toISOString(), verified: true } as any,
        },
      });
      saved.push(asset);
      await logAudit(params.id, "asset:uploaded", { payload: { assetId, file: file.name } });
    }

    return NextResponse.json({ assets: saved });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const assets = await prisma.asset.findMany({ where: { jobId: params.id } });
  return NextResponse.json({ assets });
}
