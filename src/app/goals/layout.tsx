import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Goals",
  description: "Savings goals and how far along they are.",
  robots: { index: false, follow: false },
};

export default function GoalsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
