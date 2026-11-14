import { NewProjectButton } from "./new-project-button";
import { TemplateSection } from "./template-section";

export function EmptyProjects() {
  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="flex max-w-xl flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight text-balance text-foreground">
            Design your first system
          </h1>
          <p className="text-sm text-pretty text-muted-foreground">
            Open a pre-built architecture to run a simulation straight away, or
            start from a blank canvas and wire up your own.
          </p>
        </div>
        <NewProjectButton />
      </section>

      <TemplateSection />
    </div>
  );
}
