"use client";

import { cssVariables } from "@/theme/tokens";
import "./globals.css";

// Shown when the root layout itself fails, so it brings its own document and colours.
export default function GlobalError({ retry }: { error: Error; retry: () => void }) {
  return (
    <html lang="en">
      <head>
        <title>Something went wrong | Pension planner</title>
        <style dangerouslySetInnerHTML={{ __html: cssVariables() }} />
      </head>
      <body>
        <main className="mx-auto max-w-md p-6 space-y-4">
          <h1 className="text-2xl font-semibold">Something went wrong</h1>
          <p role="alert" className="note note-error">The app could not be shown. Your saved data is not affected.</p>
          <button type="button" className="btn-primary" onClick={() => retry()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
