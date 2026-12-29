import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md p-6 space-y-4">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="note">There is no page at this address.</p>
      <Link href="/">Go to the start page</Link>
    </main>
  );
}
