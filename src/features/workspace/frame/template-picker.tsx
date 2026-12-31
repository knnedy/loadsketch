"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { LoaderCircle, Plus, Trash2, X } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import { dots, Drawing } from "@/components/diagram-preview";
import { Logo } from "@/components/logo";
import { Scroll } from "@/components/scroll";
import { Problem } from "@/components/window";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { pictureOf } from "@/lib/catalog/example";
import { templates } from "@/lib/catalog/templates";
import { logosOf, type ProjectPreview } from "@/lib/topology/preview";
import {
  deleteTemplate,
  getTemplate,
  type TemplateSummary,
} from "../actions/template-actions";
import { describeTemplateError } from "../panels/save-template-dialog";

const LOGOS = 3;

function Name({ id, name, preview }: { id: string; name: string; preview: ProjectPreview | null }) {
  return (
    <Tabs.Tab
      value={id}
      className="press flex h-9.5 w-full items-center justify-between gap-3 rounded-lg px-2.5 text-left font-medium text-muted-foreground -outline-offset-2! hover:text-foreground data-active:bg-(--hover) data-active:text-foreground">
      <span className="truncate">{name}</span>
      <span className="flex shrink-0 gap-1.5">
        {preview && logosOf(preview, LOGOS).map((icon) => <Logo key={icon} icon={icon} size={15} />)}
      </span>
    </Tabs.Tab>
  );
}

// The large picture, with what it is and the way to use it below.
function Sheet({ id, preview, children }: { id: string; preview: ProjectPreview | null; children: ReactNode }) {
  return (
    <Tabs.Panel value={id} className="flex min-h-0 flex-1 flex-col outline-none">
      <div className={`grid min-h-0 flex-1 place-items-center p-5 max-sm:h-40 max-sm:flex-none sm:p-7 ${dots}`}>
        {preview ? (
          <Drawing preview={preview} names="under" className="size-full" />
        ) : (
          <p className="text-muted-foreground">There is no picture of this one.</p>
        )}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-x-8 gap-y-3 border-t px-4.5 py-3.5 max-sm:flex-col max-sm:items-stretch sm:min-h-22">
        {children}
      </div>
    </Tabs.Panel>
  );
}

// On a canvas with a design there are two ways, because both make sense.
function Use({ empty, pending = false, onUse }: { empty: boolean; pending?: boolean; onUse: (instead: boolean) => void }) {
  const button = "whitespace-nowrap max-sm:flex-1 max-sm:px-2 disabled:cursor-wait disabled:opacity-70";
  return (
    <>
      {!empty && (
        <button type="button" disabled={pending} onClick={() => onUse(true)} className={`${secondary} ${button}`}>
          Replace my design
        </button>
      )}
      <button type="button" disabled={pending} onClick={() => onUse(false)} className={`${primary} ${button}`}>
        {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" />}
        {empty ? "Use this template" : "Add beside it"}
      </button>
    </>
  );
}

const shelf = "px-2.5 pt-2 pb-1 text-xs font-medium text-muted-foreground";

// Templates are looked at one at a time: names on one side, and a picture large
// enough to read on the other.
export function TemplatePicker({
  userTemplates,
  onClose,
}: {
  userTemplates?: TemplateSummary[];
  onClose: () => void;
}) {
  const { addTemplate, insert, replace } = useDiagram();
  const say = useTopologyStore((s) => s.say);
  const openPanel = useTopologyStore((s) => s.openPanel);
  const empty = useTopologyStore((s) => s.nodes.length === 0);
  const [ready] = useState(() =>
    templates.map((template) => ({ template, preview: pictureOf(template.id) })),
  );
  const [picked, setPicked] = useState(templates[0].id);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Undo is right there, so replacing doesn't ask first.
  const done = (instead: boolean) => {
    if (instead) say("Your design was replaced. Undo brings it back.");
    onClose();
  };

  const pick = (id: string) => {
    setPicked(id);
    setAsking(false);
    setError(null);
  };
  const addOwn = (id: string, instead: boolean) => {
    setError(null);
    startTransition(async () => {
      const result = await getTemplate(id).catch(() => null);
      if (!result?.ok) return setError(describeTemplateError(result?.error));
      (instead ? replace : insert)(result.nodes, result.edges);
      done(instead);
    });
  };
  const erase = (id: string) => {
    setError(null);
    startTransition(async () => {
      const result = await deleteTemplate(id).catch(() => null);
      setAsking(false);
      if (!result?.ok) return setError(describeTemplateError(result?.error));
      setPicked(templates[0].id);
    });
  };

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b pr-2.5 pl-4.5">
        <h2 className="text-base font-semibold">Templates</h2>
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground max-sm:invisible">
          {!empty && "Beside yours it stays a design of its own, and a run tests one at a time."}
        </p>
        <button
          type="button"
          aria-label="Close"
          title="Close (Esc)"
          onClick={onClose}
          className="press grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>
      <Tabs.Root
        value={picked}
        onValueChange={pick}
        orientation="vertical"
        className="flex min-h-0 flex-1 max-sm:flex-col-reverse">
        <Scroll className="max-sm:min-h-0 max-sm:flex-1 max-sm:border-t sm:w-60 sm:shrink-0 sm:border-r">
          <Tabs.List activateOnFocus aria-label="Templates" className="p-2">
            {userTemplates && (
              <>
                <h3 className={shelf}>Yours</h3>
                {userTemplates.map(({ id, name, preview }) => (
                  <Name key={id} id={id} name={name} preview={preview} />
                ))}
                <button
                  type="button"
                  disabled={empty}
                  onClick={() => openPanel("save-template")}
                  className="press flex h-9.5 w-full items-center gap-2 rounded-lg px-2.5 font-medium text-primary hover:bg-(--hover) disabled:text-muted-foreground disabled:opacity-60">
                  <Plus className="size-4" />
                  Save this design
                </button>
                <h3 className={`${shelf} mt-2`}>Ready made</h3>
              </>
            )}
            {ready.map(({ template, preview }) => (
              <Name key={template.id} id={template.id} name={template.name} preview={preview} />
            ))}
          </Tabs.List>
        </Scroll>
        <div className="flex min-w-0 flex-col sm:flex-1">
          {userTemplates?.map(({ id, name, description, preview }) => (
            <Sheet key={id} id={id} preview={preview}>
              {asking ? (
                <>
                  <p className="min-w-0 truncate font-medium">Delete “{name}”?</p>
                  <div className="flex shrink-0 gap-2">
                    <button autoFocus type="button" onClick={() => setAsking(false)} className={`${secondary} max-sm:flex-1`}>Keep it</button>
                    <button type="button" disabled={pending} onClick={() => erase(id)} className={`${secondary} text-(--hot) max-sm:flex-1`}>Delete it</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="min-w-0 leading-5">
                    <p className="truncate font-semibold">{name}</p>
                    {description && (
                      <p className="line-clamp-2 text-pretty wrap-anywhere text-muted-foreground">{description}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      aria-label={`Delete ${name}`}
                      title="Delete this template"
                      onClick={() => setAsking(true)}
                      className="press grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-(--hot)">
                      <Trash2 className="size-4" />
                    </button>
                    <Use empty={empty} pending={pending} onUse={(instead) => addOwn(id, instead)} />
                  </div>
                </>
              )}
            </Sheet>
          ))}
          {ready.map(({ template, preview }) => (
            <Sheet key={template.id} id={template.id} preview={preview}>
              <div className="min-w-0 leading-5 text-pretty">
                <p className="font-semibold">{template.description}</p>
                <p className="text-muted-foreground max-sm:hidden">
                  <span className="font-medium text-primary">Find out:</span> {template.tries[0].asks}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Use
                  empty={empty}
                  onUse={(instead) => {
                    addTemplate(template, instead);
                    done(instead);
                  }}
                />
              </div>
            </Sheet>
          ))}
          {error && <div className="px-4.5 pb-3.5"><Problem>{error}</Problem></div>}
        </div>
      </Tabs.Root>
    </>
  );
}
