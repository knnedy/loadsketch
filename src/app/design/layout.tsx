import type { Metadata } from "next";
import { Host_Grotesk } from "next/font/google";
import { notFound } from "next/navigation";
import { PreviewBar } from "@/features/design/components/preview-bar";
import "@/features/design/studio.css";

const host = Host_Grotesk({ variable: "--font-host", subsets: ["latin"] });

export const metadata: Metadata = { title: "Design preview | Faultscape" };

export default function DesignLayout({ children }: LayoutProps<"/design">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className={`${host.variable} studio min-h-dvh`}>
      <PreviewBar round="design" />
      {children}
    </div>
  );
}
