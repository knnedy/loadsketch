import type { Metadata } from "next";
import {
  Figtree,
  Hanken_Grotesk,
  Instrument_Sans,
  Onest,
} from "next/font/google";
import { notFound } from "next/navigation";
import { PreviewBar } from "@/features/design/components/preview-bar";
import "@/features/design/designs.css";

const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"] });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
const instrument = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
});
const onest = Onest({ variable: "--font-onest", subsets: ["latin"] });

export const metadata: Metadata = { title: "Design preview | Faultscape" };

export default function DesignLayout({ children }: LayoutProps<"/design">) {
  if (process.env.NODE_ENV === "production") notFound();
  const fonts = [hanken, figtree, instrument, onest].map((f) => f.variable);
  return (
    <div className={fonts.join(" ")}>
      <PreviewBar />
      {children}
    </div>
  );
}
