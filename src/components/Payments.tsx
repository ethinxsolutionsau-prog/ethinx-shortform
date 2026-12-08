"use client";

import { useEffect, useState } from "react";

type CheckoutLinks = { single: string | null; four: string | null };

export default function Payments({ jobId, pack }: { jobId?: string; compact?: boolean; pack?: string }) {
  const [links, setLinks] = useState<CheckoutLinks | null>(null);

  useEffect(() => {
    fetch("/api/payments", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then(setLinks)
      .catch(() => setLinks({ single: null, four: null }));
  }, []);

  if (!links) return <p className="text-sm text-zinc-600">Loading checkout…</p>;
  if (!jobId) return <p className="text-sm text-zinc-600">Submit your campaign brief to continue to checkout.</p>;

  const single = pack === "single";
  const url = single ? links.single : links.four;
  if (!url) return <p className="text-sm text-zinc-600">Online checkout is unavailable for this order.</p>;

  return (
    <div className="space-y-2">
      <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-lg bg-black px-4 py-2 text-sm font-medium text-white">
        Pay A${single ? "199" : "550"} with Dodo
      </a>
      <p className="text-sm text-zinc-600">Order reference: {jobId}. Keep your Dodo receipt for payment confirmation.</p>
    </div>
  );
}
