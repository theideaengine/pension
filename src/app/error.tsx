"use client";

// Shown when a page fails while it is drawn. The details are in the server log, not on screen.
export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <main className="mx-auto max-w-md p-6 space-y-4">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p role="alert" className="note note-error">This page could not be shown. Your saved data is not affected.</p>
      <button type="button" className="btn-primary" onClick={() => retry()}>
        Try again
      </button>
    </main>
  );
}
