"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { MAX_PROJECT_NAME_LENGTH, cn } from "@/lib/utils";
import {
  deleteProject,
  renameProject,
  type ActionResult,
} from "../actions/project-actions";

type ActionError = Extract<ActionResult, { ok: false }>["error"];

function describeError(error: ActionError) {
  switch (error) {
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
      const result = await renameProject(id, value);
      if (result.ok) {
        onClose();
        return;
      }
      if (result.error === "unauthorized") {
        router.push("/sign-in?redirect=%2Fprojects");
        return;
      }
      setError(describeError(result.error));
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Rename project</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            maxLength={MAX_PROJECT_NAME_LENGTH}
            aria-label="Project name"
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending || value.trim().length === 0}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  id,
  name,
  onClose,
}: {
  id: string;
  name: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    setError(null);
    startTransition(async () => {
      const result = await deleteProject(id);
      if (result.ok) {
        onClose();
        return;
      }
      if (result.error === "unauthorized") {
        router.push("/sign-in?redirect=%2Fprojects");
        return;
      }
      setError(describeError(result.error));
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete project</DialogTitle>
          <DialogDescription>
            &ldquo;{name}&rdquo; and its diagram will be permanently deleted.
            This can&rsquo;t be undone.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={handleDelete}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectActions({
  id,
  name,
  className,
}: {
  id: string;
  name: string;
  className?: string;
}) {
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Actions for ${name}`}
          className={cn(
            "flex size-8 items-center justify-center rounded-lg border border-border bg-card/90 text-muted-foreground backdrop-blur-sm transition-opacity outline-none hover:text-foreground focus-visible:opacity-100 aria-expanded:opacity-100",
            className,
          )}>
          <MoreHorizontal size={16} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem
            onClick={() => setRenameOpen(true)}
            className="gap-2 text-sm">
            <Pencil size={14} />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setDeleteOpen(true)}
            className="gap-2 text-sm text-destructive">
            <Trash2 size={14} />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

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
          onClose={() => setDeleteOpen(false)}
        />
      )}
    </>
  );
}
