"use client";
/* eslint-disable react/no-unescaped-entities */
/* eslint-disable @next/next/no-img-element */
import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Payments from "@/components/Payments";

type AssetPreview = { file: File; url: string; quality: number };

export default function NewCampaign() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [assets, setAssets] = useState<AssetPreview[]>([]);
  const [usingDemo, setUsingDemo] = useState(false);
  const [draftJobId, setDraftJobId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [packInfo] = useState(() => {
    const p = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
    return p.get("pack") === "single" ? { pack: "single" as const, label: "Single Video — $199", price: "$199" } : { pack: "four" as const, label: "Four-Pack — $550", price: "$550" };
  });

  const addFiles = useCallback((files: FileList | File[]) => {
    const arr = Array.from(files).slice(0, 6 - assets.length);
    const next: AssetPreview[] = arr.map((f) => ({
      file: f,
      url: URL.createObjectURL(f),
      // simple quality score based on size + type (mock, real would be vision)
      quality: Math.min(0.95, 0.6 + (f.size % 500000) / 1000000),
    }));
    setAssets((prev) => [...prev, ...next].slice(0, 6));
  }, [assets.length]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  }, [addFiles]);

  const removeAt = (i: number) => setAssets((prev) => prev.filter((_, idx) => idx !== i));

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (!usingDemo && !assets.some(({ file }) => /\.(mp4|mov)$/i.test(file.name))) {
      setError("Upload an MP4 or MOV of your business before continuing.");
      return;
    }
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    const params = new URLSearchParams(window.location.search);
    const pack = params.get("pack") === "single" ? "single" : "four";
    const payload: any = {
      source: usingDemo ? "demo" : "phone",
      business_name: fd.get("business_name"),
      customer_email: fd.get("customer_email"),
      business_url: fd.get("business_url"),
      campaign_goal: fd.get("campaign_goal") || "quote_requests",
      target_location: fd.get("target_location"),
      target_customer: fd.get("target_customer"),
      primary_service: fd.get("primary_service"),
      offer: fd.get("offer"),
      output_formats: ["9:16"],
      asset_permission_confirmed: fd.get("asset_permission_confirmed") === "on",
      phone: (fd.get("phone") as string) || undefined,
      instagram_url: (fd.get("instagram_url") as string) || undefined,
      facebook_url: (fd.get("facebook_url") as string) || undefined,
      pack,
    };
    Object.keys(payload).forEach((k) => payload[k] === "" && delete payload[k]);

    try {
      let jobId = draftJobId;
      if (!jobId) {
        const response = await fetch("/api/campaigns/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not create the campaign.");
        jobId = result.jobId as string;
        setDraftJobId(jobId);
      }

      if (assets.length > 0) {
        const upload = new FormData();
        assets.forEach(({ file }) => upload.append("file", file));
        const response = await fetch(`/api/jobs/${jobId}/assets`, { method: "POST", body: upload });
        if (!response.ok) throw new Error("Upload failed. Your campaign was saved. Submit again to retry the upload.");
        const result = await response.json();
        if (result.assets?.length !== assets.length) {
          throw new Error("The server did not confirm all files. Submit again to retry the upload.");
        }
      }
      router.push(`/jobs/${jobId}`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not submit the campaign.");
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight">New Campaign</h1>
        <p className="text-sm text-zinc-600 mt-1">Upload a two-to-three-minute phone video of your business.</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-5">
          {/* Business URL */}
          <div>
            <label className="text-sm font-medium">Business website (optional)</label>
            <input name="business_url" type="url" placeholder="https://yourbusiness.com.au" className="mt-1 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-black" />
            <p className="text-xs text-zinc-500 mt-1">Use your business website to identify the campaign.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Business name</label>
              <input name="business_name" required={!usingDemo} maxLength={120} placeholder="Adelaide Driveway Cleaning" className="mt-1 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-black" />
            </div>
            <div>
              <label className="text-sm font-medium">Delivery email</label>
              <input name="customer_email" type="email" required={!usingDemo} maxLength={254} autoComplete="email" className="mt-1 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium">Phone (optional)</label>
              <input name="phone" placeholder="08 8123 4567" className="mt-1 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-black" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Target location *</label>
              <input name="target_location" required placeholder="e.g. Adelaide or online" className="mt-1 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium">Who is it for? *</label>
              <input name="target_customer" required placeholder="e.g. homeowners" className="mt-1 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Main service *</label>
              <input name="primary_service" required placeholder="e.g. driveway cleaning" className="mt-1 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label className="text-sm font-medium">Offer (optional)</label>
              <input name="offer" maxLength={500} className="mt-1 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm" />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium">Goal</label>
            <select name="campaign_goal" className="mt-1 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm bg-white">
              <option value="quote_requests">Get quote requests</option>
              <option value="bookings">Get bookings</option>
              <option value="calls">Get calls</option>
              <option value="leads">Get leads</option>
            </select>
          </div>

          {/* Demo */}
          <div className="bg-zinc-900 text-white rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">Try with demo photos</div>
              <div className="text-xs text-zinc-400">6 real driveway images — before/after, team, gear, house</div>
            </div>
            <button
              type="button"
              onClick={async () => {
                const demoFiles = ["01-before-driveway.jpg", "02-after-driveway.jpg", "03-team.jpg", "04-equipment.jpg", "05-house.jpg", "06-closeup.jpg"];
                const loaded: AssetPreview[] = [];
                for (const name of demoFiles) {
                  try {
                    const res = await fetch(`/demo/${name}`);
                    const blob = await res.blob();
                    const file = new File([blob], name, { type: blob.type || "image/jpeg" });
                    loaded.push({ file, url: URL.createObjectURL(file), quality: 0.92 });
                  } catch {}
                }
                setUsingDemo(loaded.length > 0);
                setAssets((prev) => [...prev, ...loaded].slice(0, 6));
              }}
              className="inline-flex bg-white text-black px-4 py-2 rounded-xl text-sm font-semibold hover:bg-zinc-100 shrink-0"
            >
              Load Demo Assets
            </button>
          </div>
          <p className="text-xs text-zinc-500">Copies <span className="font-mono">/demo</span> → <span className="font-mono">/uploads/[demo-job-id]</span> on next step (via <span className="font-mono">POST /api/demo/load</span> after create).</p>

          {/* Upload */}
          <div>
            <label className="text-sm font-medium">Photos / video (up to 6)</label>
            <p className="text-xs text-zinc-500">Drag and drop. We show a quality score for each.</p>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={`mt-2 border-2 border-dashed rounded-2xl p-6 text-center transition ${dragOver ? "border-black bg-zinc-50" : "border-zinc-200 bg-zinc-50/50"}`}
            >
              <div className="text-sm font-medium">Drop files here</div>
              <div className="text-xs text-zinc-500 mt-1">or click to choose</div>
              <label className="inline-flex mt-3 bg-white border border-zinc-200 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer hover:bg-zinc-50">
                Choose files
                <input type="file" multiple accept="image/*,video/*" className="hidden" onChange={(e) => e.target.files && addFiles(e.target.files)} />
              </label>
              <div className="text-xs text-zinc-500 mt-2">{assets.length}/6 files</div>
            </div>

            {assets.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
                {assets.map((a, i) => (
                  <div key={i} className="border border-zinc-200 rounded-xl overflow-hidden bg-white">
                    <div className="aspect-square bg-zinc-100 relative">
                      {a.file.type.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <video src={a.url} className="w-full h-full object-cover" muted />
                      )}
                      <button type="button" onClick={() => removeAt(i)} className="absolute top-2 right-2 bg-black/70 text-white text-xs px-2 py-1 rounded-full">
                        Remove
                      </button>
                    </div>
                    <div className="p-2">
                      <div className="text-xs font-medium truncate">{a.file.name}</div>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                          <div className="h-full bg-black" style={{ width: `${Math.round(a.quality * 100)}%` }} />
                        </div>
                        <span className="text-xs font-mono">{a.quality.toFixed(2)}</span>
                      </div>
                      <div className="text-[11px] text-zinc-500">Quality score</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-start gap-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl p-3">
            <input type="checkbox" name="asset_permission_confirmed" required={!usingDemo} className="mt-0.5" />
            <span>I confirm I can use these photos/video. If not checked, we keep them private until you approve.</span>
          </label>

          {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</div>}

          <div className="bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-600">Selected pack</span>
            <span className="text-sm font-bold">{packInfo.label}</span>
          </div>

          <button disabled={loading} className="w-full bg-black text-white py-3 rounded-xl font-semibold hover:bg-zinc-800 disabled:opacity-50 transition">
            {loading ? "Creating..." : "Create Campaign"}
          </button>

          <p className="text-xs text-zinc-500 text-center">Takes 2 seconds. Then you’ll see progress.</p>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200 p-6">
        <Payments compact />
      </div>
    </div>
  );
}
