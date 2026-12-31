import { useState, type FormEvent } from "react";
import { problemOf, type Answer } from "./auth-form-parts";

// What went wrong with a request, in our own words, or null.
export const wrongIn = async (request: Promise<Answer>) =>
  problemOf(await request.catch(() => null))?.text ?? null;

// Does one thing at a time. `send` gives back what went wrong, if anything did.
export function useSaving(send: (form: FormData) => Promise<string | null>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function run(form = new FormData()) {
    setProblem(null);
    setBusy(true);
    setProblem(await send(form));
    setBusy(false);
  }
  return {
    busy,
    problem,
    run: () => void run(),
    submit: (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void run(new FormData(event.currentTarget));
    },
  };
}
