import type { Metadata } from "next";
import Link from "next/link";
import { primary } from "@/components/buttons";
import { MessagePage } from "@/components/message-page";

export const metadata: Metadata = { title: "Not found | Faultscape" };

export default function NotFound() {
  return (
    <MessagePage
      number="404"
      title="This page doesn’t exist"
      action={
        <Link href="/" className={`${primary} h-11! px-5! text-sm!`}>
          Go to the home page
        </Link>
      }>
      The address may have a typo, or the page has moved. The 404 still works,
      though. Drag it around, or click a part to take it down.
    </MessagePage>
  );
}
