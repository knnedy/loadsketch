import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewBar } from "@/features/design/components/preview-bar";
import "@/features/design/designs.css";

export const metadata: Metadata = { title: "Design preview | Faultscape" };

export default function DesignLayout({ children }: LayoutProps<"/design">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <PreviewBar />
      {children}
    </>
  );
}
