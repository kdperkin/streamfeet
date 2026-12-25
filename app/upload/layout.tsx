import CreatorOnly from "@/components/CreatorOnly";

export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <CreatorOnly next="/upload">{children}</CreatorOnly>;
}
