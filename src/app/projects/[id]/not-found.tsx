import Link from "next/link";
import { primary } from "@/components/buttons";
import { MessagePage } from "@/components/message-page";

export default function NotFound() {
  return (
    <MessagePage
      number="404"
      title="This project isn’t here"
      action={
        <Link href="/projects" className={`${primary} h-11! px-5! text-sm!`}>
          All projects
        </Link>
      }>
      It may have been deleted, or it belongs to another account.
    </MessagePage>
  );
}
