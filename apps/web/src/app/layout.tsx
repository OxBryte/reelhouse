import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Hanken_Grotesk } from "next/font/google";
import "./globals.css";

const display = Bebas_Neue({ variable: "--font-mark", weight: "400", subsets: ["latin"] });
const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Reelhouse: films that fit your night", template: "%s · Reelhouse" },
  description: "Tell Reelhouse how long you have and how you feel. It plans a film night that ends on time.",
};
export const viewport: Viewport = { themeColor: "#141414" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
