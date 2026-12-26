import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Scenarios",
  description:
    "Retirement assumptions that the projection runs on.",
  robots: { index: false, follow: false },
};

export default function ScenariosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
