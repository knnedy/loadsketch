"use client";

import Link from "next/link";
import { secondary } from "@/components/buttons";
import { ErrorPage, type ErrorProps } from "@/components/error-page";

export default function ProjectError(props: ErrorProps) {
  return (
    <ErrorPage
      {...props}
      title="This project didn’t open"
      other={
        <Link href="/projects" className={`${secondary} h-11! px-5! text-sm!`}>
          All projects
        </Link>
      }>
      Something broke on our side. Everything that was saved is still there.
    </ErrorPage>
  );
}
