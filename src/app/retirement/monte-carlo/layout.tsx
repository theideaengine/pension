import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Projection",
  description: "Run many possible market paths and see how often the money lasts.",
  robots: { index: false, follow: false },
};

export default function MonteCarloLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
