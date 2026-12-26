"use client";

import { useEffect, useState } from "react";
import AppLayout from "@/components/AppLayout";
import OverviewView from "@/components/overview/OverviewView";
import type { OverviewData } from "@/lib/overview-types";
import { messageOf, requestJson } from "@/lib/client-api";

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    requestJson<{ data: OverviewData }>("/api/overview", undefined, "Could not load the overview")
      .then((j) => setData(j.data))
      .catch((e) => setError(messageOf(e, "Could not load the overview")));
  }, []);

  return (
    <AppLayout>
      {error && (
        <p role="alert" className="note note-error">
          {error}{" "}
          <button className="btn-ghost" onClick={() => window.location.reload()}>
            Try again
          </button>
        </p>
      )}
      {!data && !error && <p className="text-ink-soft">Loading</p>}
      {data && <OverviewView data={data} />}
    </AppLayout>
  );
}
