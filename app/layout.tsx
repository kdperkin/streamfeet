import type { Metadata, Viewport } from "next";
import "./globals.css";
import AgeGate from "@/components/AgeGate";
import BottomNav from "@/components/BottomNav";
import CeoBar from "@/components/CeoBar";
import { getMe } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Streamfeet",
  description: "Verified creators. Foot photos and live streams.",
  robots: { index: false }, // keep out of search until age assurance + legal review are done
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#000" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe().catch(() => null);
  return (
    <html lang="en">
      <body>
        <div className="app">
          {children}
          <CeoBar />
          <BottomNav meHandle={me?.handle} />
        </div>
        <AgeGate />
      </body>
    </html>
  );
}
