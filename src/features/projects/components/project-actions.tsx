"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Menu } from "@base-ui/react/menu";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { primary, secondary, TextField } from "@/components/controls";
import { Item, popup } from "@/components/menu";
import { Picture, Problem, Window } from "@/components/window";
import type { ProjectPreview } from "@/lib/topology/preview";
import { MAX_PROJECT_NAME_LENGTH } from "@/lib/utils";
import {
  deleteProject,
  renameProject,
  type ActionResult,
} from "../actions/project-actions";

type ActionError = Extract<ActionResult, { ok: false }>["error"];

function describeError(error?: ActionError) {
  switch (error) {
    case undefined:
      return "Couldn't reach the server. Check your connection and try again.";
    case "invalid":
      return `Use between 1 and ${MAX_PROJECT_NAME_LENGTH} characters.`;
    case "not_found":
      return "This project no longer exists.";
    case "unauthorized":
      return "Your session has expired. Sign in again.";
  }
}

function RenameDialog({
  id,
  name,
  onClose,
}: {
  id: string;
  name: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await renameProject(id, value).catch(() => null);
      if (result?.ok) {
        onClose();
        return;
      }
      if (result?.error === "unauthorized") {
        router.push("/sign-in?redirect=%2Fprojects");
        return;
      }
      setError(describeError(result?.error));
    });
  }

  return (
    <Window title="Rename project" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 p-5">
        <TextField
          label="Name"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          maxLength={MAX_PROJECT_NAME_LENGTH}
        />
        {error && <Problem>{error}</Problem>}
        <button type="submit" disabled={pending || !value.trim()} className={`${primary} h-10! w-full disabled:opacity-60`}>
          {pending ? "Renaming…" : "Rename"}
        </button>
      </form>
    </Window>
  );
}

function DeleteDialog({
  id,
  name,
  preview,
  onClose,
}: {
  id: string;
  name: string;
  preview: ProjectPreview | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const keep = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    setError(null);
    startTransition(async () => {
      const result = await deleteProject(id).catch(() => null);
      if (result?.ok) {
        onClose();
        return;
      }
      if (result?.error === "unauthorized") {
        router.push("/sign-in?redirect=%2Fprojects");
        return;
      }
      setError(describeError(result?.error));
    });
  }

  return (
    <Window title={`Delete “${name}”?`} first={keep} onClose={onClose}>
      {preview && <Picture preview={preview} className="h-48 border-b" />}
      <div className="p-5">
        <p className="leading-5 text-pretty">
          The design, its earlier versions and its share link go with it. This can’t be undone.
        </p>
        {error && <div className="mt-3"><Problem>{error}</Problem></div>}
        <div className="mt-5 flex gap-2">
          <button ref={keep} type="button" onClick={onClose} className={`${primary} flex-1`}>Keep it</button>
          <button type="button" disabled={pending} onClick={handleDelete} className={`${secondary} flex-1 text-(--hot) disabled:opacity-60`}>
            {pending ? "Deleting…" : "Delete it"}
          </button>
        </div>
      </div>
    </Window>
  );
}

export function ProjectActions({
  id,
  name,
  preview,
  className = "",
}: {
  id: string;
  name: string;
  preview: ProjectPreview | null;
  className?: string;
}) {
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          aria-label={`Actions for ${name}`}
          className={`press grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground data-popup-open:bg-(--hover) ${className}`}>
          <MoreHorizontal className="size-4" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="end" sideOffset={4} className="z-50 outline-none">
            <Menu.Popup className={popup}>
              <Item icon={<Pencil />} onSelect={() => setRenameOpen(true)}>Rename</Item>
              <Item icon={<Trash2 />} danger onSelect={() => setDeleteOpen(true)}>Delete</Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>

      {renameOpen && (
        <RenameDialog
          id={id}
          name={name}
          onClose={() => setRenameOpen(false)}
        />
      )}
      {deleteOpen && (
        <DeleteDialog
          id={id}
          name={name}
          preview={preview}
          onClose={() => setDeleteOpen(false)}
        />
      )}
    </>
  );
}
