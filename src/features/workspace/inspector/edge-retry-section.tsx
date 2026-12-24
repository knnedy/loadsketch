import {
  Callout,
  Field,
  Section,
  Stepper,
  UnitInput,
} from "@/components/field-parts";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { formatRate } from "@/lib/simulation/capacity";
import type { TopologyEdgeData } from "@/lib/topology/types";

const DEFAULT_BACKOFF_MS = 100;

function backoffText(backoff: number, retries: number) {
  const delays = Array.from(
    { length: retries },
    (_, i) => `${formatRate(backoff * 2 ** i)} ms`,
  ).join(", ");
  const text = `Delays: ${delays}. Exponential, ×2 per attempt.`;
  return backoff < DEFAULT_BACKOFF_MS
    ? `${text} Resolution is 100 ms, one simulation tick.`
    : text;
}

export function EdgeRetrySection({
  id,
  data,
  retries,
  isAsync,
  targetLabel,
}: {
  id: string;
  data: TopologyEdgeData;
  retries: number;
  isAsync: boolean;
  targetLabel: string;
}) {
  const updateEdgeRetry = useTopologyStore((s) => s.updateEdgeRetry);
  const backoff = data.backoffMs ?? DEFAULT_BACKOFF_MS;

  return (
    <Section title="Retry policy">
      {isAsync ? (
        <Callout>
          Retries apply to synchronous edges only. An async caller never
          observes the failure, so there is nothing to retry.
        </Callout>
      ) : (
        <>
          <Field
            id="edge-retries"
            label="Max retries"
            hint={
              retries === 0
                ? "Disabled: a failed call fails the request."
                : `Up to ${retries} additional ${retries === 1 ? "attempt" : "attempts"} per failed call.`
            }
            changed={data.retries !== undefined}
            onReset={() => updateEdgeRetry(id, { retries: undefined })}>
            <Stepper
              id="edge-retries"
              value={retries}
              min={0}
              max={5}
              decrementLabel="Fewer retries"
              incrementLabel="More retries"
              onChange={(next) =>
                updateEdgeRetry(id, { retries: next ? next : undefined })
              }
            />
          </Field>
          {retries > 0 && (
            <>
              <Field
                id="edge-backoff"
                label="Initial backoff"
                hint={backoffText(backoff, retries)}
                changed={data.backoffMs !== undefined}
                onReset={() => updateEdgeRetry(id, { backoffMs: undefined })}>
                <UnitInput
                  id="edge-backoff"
                  value={data.backoffMs}
                  base={DEFAULT_BACKOFF_MS}
                  unit="ms"
                  min={0}
                  max={5000}
                  onChange={(backoffMs) => updateEdgeRetry(id, { backoffMs })}
                />
              </Field>
              <Callout tone="warning">
                Retry amplification: every retry is extra load on{" "}
                {targetLabel}. Near saturation this can sustain an overload
                (retry storm).
              </Callout>
            </>
          )}
        </>
      )}
    </Section>
  );
}
