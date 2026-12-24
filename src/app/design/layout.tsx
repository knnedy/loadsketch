import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { notFound } from "next/navigation";
import { DesignSwitcher } from "@/features/design/components/design-switcher";
import "@/features/design/survey.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = { title: "Design preview | Faultscape" };

export default function DesignLayout({ children }: LayoutProps<"/design">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className={`${archivo.variable} survey flex min-h-dvh flex-col`}>
      <DesignSwitcher />
      {children}
    </div>
  );
}
