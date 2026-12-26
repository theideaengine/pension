import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Calculators",
  description:
    "State pension estimates and the gap between your income and what you need.",
  robots: { index: false, follow: false },
};

export default function CalculatorsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
