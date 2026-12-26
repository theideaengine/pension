import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Places to retire",
  description: "Compare the monthly costs of places you add.",
  robots: { index: false, follow: false },
};

export default function RetirementDestinationsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
