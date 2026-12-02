import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "RU Advisor | Scarlet Labs",
  description: "A source-grounded academic advisor for Rutgers students.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
