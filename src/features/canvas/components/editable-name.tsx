"use client";

import { useRef, useState } from "react";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";

// Text that turns into a field on a double-click.
export function EditableName({
  value,
  label,
  readOnly,
  onChange,
  className = "",
}: {
  value: string;
  label: string;
  readOnly: boolean;
  onChange: (value: string) => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  // Escape blurs the field too, and must not save.
  const cancelled = useRef(false);
  if (!editing) {
    return (
      <span
        title={value}
        onDoubleClick={(event) => {
          if (readOnly) return;
          event.stopPropagation();
          cancelled.current = false;
          setEditing(true);
        }}
        className={className}>
        {value}
      </span>
    );
  }
  return (
    <input
      autoFocus
      aria-label={label}
      defaultValue={value}
      maxLength={MAX_LABEL_LENGTH}
      onFocus={(event) => event.target.select()}
      onBlur={(event) => {
        const next = event.target.value.trim();
        if (!cancelled.current && next && next !== value) onChange(next);
        setEditing(false);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") cancelled.current = true;
        if (event.key === "Escape" || event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
      className={`nodrag nopan -mx-1 rounded-sm bg-card px-1 ${className}`}
    />
  );
}
