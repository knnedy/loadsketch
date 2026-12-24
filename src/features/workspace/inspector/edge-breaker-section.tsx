import {
  Callout,
  Field,
  Section,
  UnitInput,
  toPercent,
} from "@/components/field-parts";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { TopologyEdgeData } from "@/lib/topology/types";

const DEFAULT_COOLDOWN_MS = 5000;

export function EdgeBreakerSection({
  id,
  data,
  threshold,
  breaking,
  retrying,
  isAsync,
  targetLabel,
}: {
  id: string;
  data: TopologyEdgeData;
  threshold: number;
  breaking: boolean;
  retrying: boolean;
  isAsync: boolean;
  targetLabel: string;
}) {
  const updateEdgeBreaker = useTopologyStore((s) => s.updateEdgeBreaker);

  return (
    <Section title="Circuit breaker">
      {isAsync ? (
        <Callout>
          Circuit breakers apply to synchronous edges only. An async caller
          never observes failures, so there is nothing to trip on.
        </Callout>
      ) : (
        <>
          <Field
            id="edge-breaker-threshold"
            label="Failure threshold"
            hint={
              threshold === 0
                ? "Disabled. Set a failure share to enable the breaker; 0% turns it off."
                : `Opens when the smoothed failure share on this edge reaches ${toPercent(threshold)}%.`
            }
            changed={data.breakerThreshold !== undefined}
            onReset={() =>
              updateEdgeBreaker(id, { breakerThreshold: undefined })
            }>
            <UnitInput
              id="edge-breaker-threshold"
              value={
                data.breakerThreshold === undefined
                  ? undefined
                  : toPercent(data.breakerThreshold)
              }
              base={0}
              unit="%"
              min={0}
              max={95}
              step={1}
              onChange={(percent) =>
                updateEdgeBreaker(id, {
                  breakerThreshold:
                    percent === undefined ? undefined : percent / 100,
                })
              }
            />
          </Field>
          {breaking && (
            <>
              <Field
                id="edge-breaker-cooldown"
                label="Cool-down"
                hint="Time the breaker stays open before probing the target."
                changed={data.breakerCooldownMs !== undefined}
                onReset={() =>
                  updateEdgeBreaker(id, { breakerCooldownMs: undefined })
                }>
                <UnitInput
                  id="edge-breaker-cooldown"
                  value={data.breakerCooldownMs}
                  base={DEFAULT_COOLDOWN_MS}
                  unit="ms"
                  min={100}
                  max={60_000}
                  onChange={(breakerCooldownMs) =>
                    updateEdgeBreaker(id, { breakerCooldownMs })
                  }
                />
              </Field>
              <Callout>
                Open: calls fail fast without loading {targetLabel}, but the
                caller&apos;s own work is still wasted. Half-open: after the
                cool-down, 10% of calls probe the target for 1 s. If the probe
                failure share stays under the threshold the breaker closes;
                otherwise it re-opens.
              </Callout>
              {retrying && (
                <Callout>
                  Retry attempts also pass through the breaker, so they fail
                  fast while it is open and cannot amplify load on{" "}
                  {targetLabel}.
                </Callout>
              )}
            </>
          )}
        </>
      )}
    </Section>
  );
}
