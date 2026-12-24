import type { Metadata } from "next";
import {
  Bricolage_Grotesque,
  Funnel_Display,
  Host_Grotesk,
  Instrument_Sans,
} from "next/font/google";
import { notFound } from "next/navigation";
import { PreviewBar } from "@/features/design/components/preview-bar";
import "@/features/design/studio.css";
import "@/features/design/concepts/concepts.css";

const host = Host_Grotesk({ variable: "--font-host", subsets: ["latin"] });
const reservoir = Instrument_Sans({
  variable: "--font-reservoir",
  subsets: ["latin"],
});
const swarm = Funnel_Display({ variable: "--font-swarm", subsets: ["latin"] });
const model = Bricolage_Grotesque({
  variable: "--font-model",
  subsets: ["latin"],
});

export const metadata: Metadata = { title: "Design concepts | Faultscape" };

export default function Design2Layout({ children }: LayoutProps<"/design2">) {
  if (process.env.NODE_ENV === "production") notFound();
  const fonts = [host, reservoir, swarm, model].map((font) => font.variable);
  return (
    <div className={`${fonts.join(" ")} studio min-h-dvh`}>
      <PreviewBar round="design2" />
      {children}
    </div>
  );
}
