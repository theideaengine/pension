import { FIGURES_CHECKED_ON, figuresSummary } from "@/lib/calculators/constants";

/** "Figures as of" line shown under every calculator. */
export default function FiguresNote({ country }: { country: "germany" | "uk" | "both" }) {
  const f = figuresSummary();
  return (
    <p className="form-hint" data-testid="figures-as-of">
      Figures as of {FIGURES_CHECKED_ON}.{" "}
      {country !== "uk" && (
        <>
          Germany: pension value {f.germany.aktuellerRentenwert.toFixed(2).replace(".", ",")} euro per point (from {f.germany.validFrom}), average earnings {f.germany.year} {f.germany.durchschnittsentgelt.toLocaleString("en-GB")} euro{f.germany.durchschnittsentgeltProvisional ? " (provisional)" : ""}, contribution ceiling {f.germany.year} {f.germany.beitragsbemessungsgrenze.toLocaleString("en-GB")} euro.{" "}
        </>
      )}
      {country !== "germany" && (
        <>UK: full new State Pension £{f.uk.newStatePensionWeekly.toFixed(2)} a week (from {f.uk.validFrom}). </>
      )}
      Sources and status of every figure are in <code>src/lib/calculators/constants.ts</code>. Estimates, not financial advice.
    </p>
  );
}
