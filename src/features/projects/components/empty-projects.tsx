import { NewProjectButton } from "./new-project-button";
import { Examples } from "./examples";

export function EmptyProjects() {
  return (
    <main className="mx-auto w-full max-w-304 flex-1 px-5 pt-12 pb-16 sm:px-8 sm:pt-16">
      <h1 className="max-w-160 text-4xl leading-11 font-semibold tracking-tight text-balance sm:text-5xl sm:leading-14">
        What do you want to design?
      </h1>
      <p className="mt-3 max-w-130 text-[15px] leading-6 text-pretty text-muted-foreground">
        Draw a system on an empty canvas. When you want to know if it holds, run
        traffic through it and see what breaks.
      </p>
      <NewProjectButton className="mt-6 max-sm:w-full" />
      <div className="mt-14">
        <Examples />
      </div>
    </main>
  );
}
