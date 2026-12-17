import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { policies, type Snapshot } from "../model";
import { Tabs, display } from "../shared/ui";
import type { Selection } from "./Topology";
import { Editor } from "./Editor";
import type { Workbench } from "./useWorkbench";
import type { Level } from "../learning/content";

export function Inspector({
  work: w,
  snapshot,
  selection,
  tab,
  setTab,
  level,
}: {
  work: Workbench;
  snapshot: Snapshot;
  selection: Selection;
  tab: "Configure" | "Inspect";
  setTab: (t: "Configure" | "Inspect") => void;
  level?: Level;
}) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const s = w.run?.scenario ?? w.draft;
  const node =
    selection.kind === "server"
      ? snapshot.nodes.find((n) => n.id === selection.id)
      : undefined;
  const pos = w.draft.servers.findIndex((n) => n.id === node?.id);
  const final = w.run?.result.metrics.servers.find((n) => n.id === node?.id);
  const queue = node ? snapshot.waiting.get(node.id)! : [];
  return (
    <aside className="inspector panel">
      <Tabs
        items={["Configure", "Inspect"] as const}
        active={tab}
        onSelect={setTab}
        label="Inspector"
      />
      <div
        className="inspect-body"
        hidden={tab !== "Configure"}
        role="tabpanel"
        aria-label="Configure"
      >
        {level && (
          <small>
            {level.allowed.length
              ? "Only mission settings are editable."
              : "This mission uses a fixed configuration."}
          </small>
        )}
        {level && (
          <p className="muted">
            {policies[w.draft.policy]} ·{" "}
            {w.draft.traffic?.count ?? w.draft.arrivals?.length} requests
          </p>
        )}
        <Editor
          key={w.revision}
          s={w.draft}
          i={w.server}
          edit={w.edit}
          select={w.select}
          allowed={level?.allowed}
          busy={w.busy}
          tabs={tabs}
        />
      </div>
      {tab === "Inspect" && (
        <div
          className="inspect-body stack"
          role="tabpanel"
          aria-label="Inspect"
        >
          <span className="eyebrow">
            {w.run ? "At current step" : "Draft configuration"}
          </span>
          {node ? (
            <>
              <h3>{node.id}</h3>
              {s.version === 2 && (
                <dl>
                  <dt>Physical</dt>
                  <dd>{node.up ? "Up" : "Down"}</dd>
                  <dt>Routing</dt>
                  <dd>{node.eligible ? "Eligible" : "Ineligible"}</dd>
                  <dt>Probe streak</dt>
                  <dd>
                    {node.hits} good · {node.misses} bad
                  </dd>
                  <dt>Failed</dt>
                  <dd>{node.failed}</dd>
                </dl>
              )}
              <dl>
                <dt>Service time</dt>
                <dd>{node.serviceMs} ms</dd>
                <dt>Weight</dt>
                <dd>{node.weight}</dd>
                <dt>Active request</dt>
                <dd>{node.active ? "#" + node.active : "Idle"}</dd>
                <dt>Waiting</dt>
                <dd>
                  {queue.length} / {node.capacity}
                </dd>
                <dt>Completed</dt>
                <dd>{node.completed}</dd>
                <dt>Rejected</dt>
                <dd>{node.rejected}</dd>
                {final && (
                  <>
                    <dt>Final utilization</dt>
                    <dd>
                      {display(
                        final.utilization === null
                          ? null
                          : final.utilization * 100,
                        "%",
                      )}
                    </dd>
                  </>
                )}
              </dl>
              {queue.length > 0 && (
                <details>
                  <summary>Waiting IDs in order</summary>
                  <p className="mono">{queue.map((i) => "#" + i).join(", ")}</p>
                </details>
              )}
              {pos < 0 ? (
                <small>This recorded server is absent from the draft.</small>
              ) : (
                <button
                  onClick={() => {
                    w.select(pos);
                    setTab("Configure");
                  }}
                >
                  View draft server <ArrowRight />
                </button>
              )}
            </>
          ) : selection.kind === "router" ? (
            <>
              <h3>{policies[s.policy]}</h3>
              <p>
                {s.policy === "leastOutstanding"
                  ? "Choose the eligible worker with the fewest active and waiting requests. Ties use declaration order. Service speed is unknown."
                  : s.policy === "weighted"
                    ? "Smooth weighted routing favors each worker in proportion to its weight."
                    : "Assignments rotate across eligible workers, including rejected requests."}
              </p>
              {snapshot.nodes.map((n) => (
                <p key={n.id}>
                  <b>{n.id}</b> · {n.assigned} assigned
                  <br /> Weight {n.weight}
                </p>
              ))}
            </>
          ) : (
            <>
              <h3>Traffic source</h3>
              <p>{snapshot.arrived} arrivals so far</p>
              <p>
                {s.traffic
                  ? s.traffic.count +
                    " requests · " +
                    s.traffic.intervalMs +
                    " ms interval"
                  : s.arrivals!.length + " explicit arrivals"}
              </p>
              {s.arrivals && <p className="mono">{s.arrivals.join(", ")} ms</p>}
            </>
          )}
        </div>
      )}
    </aside>
  );
}
