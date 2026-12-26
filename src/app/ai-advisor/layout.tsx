import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI adviser",
  description: "Ask questions about your numbers. Needs a local model or an API key.",
  robots: { index: false, follow: false },
};

export default function AiAdvisorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
