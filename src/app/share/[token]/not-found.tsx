import Link from "next/link";
import { primary } from "@/components/buttons";
import { MessagePage } from "@/components/message-page";

export default function NotFound() {
  return (
    <MessagePage
      number="404"
      title="This link doesn’t work"
      action={
        <Link href="/" className={`${primary} h-11! px-5! text-sm!`}>
          See what Faultscape is
        </Link>
      }>
      Its owner may have stopped sharing it, or part of the address is missing.
    </MessagePage>
  );
}
