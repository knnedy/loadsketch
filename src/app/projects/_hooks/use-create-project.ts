"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type {
  AppEdge,
  AppNode,
} from "@/app/projects/[id]/_store/topology-store";
import { createProject, createProjectFromTemplate } from "../actions";

const SIGN_IN_URL = "/sign-in?redirect=%2Fprojects";

export function useCreateProject() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function create() {
    setError(null);
    startTransition(async () => {
      // A successful create redirects into the new project. The action only
      // returns when the session is gone.
      const result = await createProject();
      if (result?.error === "unauthorized") router.push(SIGN_IN_URL);
    });
  }

  function createFromTemplate(
    name: string,
    nodes: AppNode[],
    edges: AppEdge[],
  ) {
    setError(null);
    startTransition(async () => {
      const result = await createProjectFromTemplate(name, nodes, edges);
      if (result?.error === "unauthorized") {
        router.push(SIGN_IN_URL);
      } else if (result?.error === "invalid") {
        setError("This template couldn't be opened. Try a blank project.");
      }
    });
  }

  return { pending, error, create, createFromTemplate };
}
