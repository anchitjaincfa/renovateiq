import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RenovateIQ | Guest-led capital planning",
  description: "Turn hotel guest reviews and contractor quotes into an explainable renovation plan.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
