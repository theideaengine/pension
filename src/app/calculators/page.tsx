"use client";

import { useState } from "react";
import { GermanPensionCalculator, UKPensionCalculator, GapAnalysisCalculator } from "@/components/Calculators";
import AppLayout from "@/components/AppLayout";

type Tab = "german" | "uk" | "gap";

const TABS: { id: Tab; label: string; description: string }[] = [
  { id: "german", label: "German state pension", description: "From Entgeltpunkte, by retirement age" },
  { id: "uk", label: "UK State Pension", description: "From National Insurance qualifying years" },
  { id: "gap", label: "Retirement gap", description: "Pension income against the income you want" },
];

export default function CalculatorsPage() {
  const [tab, setTab] = useState<Tab>("german");

  return (
    <AppLayout>
      <h1 className="text-3xl font-semibold mb-1">Calculators</h1>
      <p className="text-ink-soft mb-4">Estimates from the official rules. German and UK rules are built in; for other countries use the retirement gap and enter the pension by hand. Nothing here is saved unless you save it.</p>
      <div role="tablist" aria-label="Calculators" className="flex gap-2 flex-wrap mb-6">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className={tab === t.id ? "btn-primary" : "btn-ghost"}
            onClick={() => setTab(t.id)}
            title={t.description}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "german" && <GermanPensionCalculator />}
        {tab === "uk" && <UKPensionCalculator />}
        {tab === "gap" && <GapAnalysisCalculator />}
      </div>
    </AppLayout>
  );
}
