import { ChevronRight, Columns2, History, X } from "lucide-react";
import { type Metrics, type Policy, type Run, policies } from "./model";
import { display } from "./Results";
export type Summary = { id: string; policy: Policy; summary: Metrics };
function RecordRow({
  item,
  active,
  choose,
}: {
  item: Summary;
  active?: boolean;
  choose: () => void;
}) {
  const m = item.summary;
  return (
    <button
      type="button"
      className="record"
      aria-pressed={active}
      onClick={choose}
    >
      <span>
        <strong>{policies[item.policy]}</strong>
        <small>{new Date(+item.id.split("-")[0]).toLocaleString()}</small>
      </span>
      <span data-label="Completed">
        {m.completed} / {m.arrived}
      </span>
      <span data-label="Rejected" className={m.rejected ? "danger" : ""}>
        {m.rejected}
      </span>
      <span data-label="P95 latency">{display(m.p95Ms, " ms")}</span>
      <span data-label="Throughput">{display(m.throughputRps, " r/s")}</span>
      <ChevronRight />
    </button>
  );
}
const labels = (
  <div className="record-head columns">
    <span>Policy / Run time</span>
    <span>Completed</span>
    <span>Rejected</span>
    <span>P95 latency</span>
    <span>Throughput</span>
  </div>
);
export function Comparison({
  runs,
  id,
  choose,
  close,
}: {
  runs: Run[];
  id?: string;
  choose: (r: Run) => void;
  close: () => void;
}) {
  return (
    <section className="comparison">
      <div className="panel-title">
        <h2>
          <Columns2 />
          Policy comparison
        </h2>
        <span className="muted">Same workload · simulated</span>
        <button
          type="button"
          className="icon push"
          title="Close comparison"
          onClick={close}
        >
          <X />
        </button>
      </div>
      {labels}
      {runs.map((r) => (
        <RecordRow
          key={r.id}
          item={{
            id: r.id,
            policy: r.scenario.policy,
            summary: r.result.metrics,
          }}
          active={id === r.id}
          choose={() => choose(r)}
        />
      ))}
    </section>
  );
}
export function ExperimentHistory({
  history,
  skipped,
  retry,
  failed,
  busy,
  restore,
  open,
}: {
  history: Summary[];
  skipped: number;
  retry: () => void;
  failed: boolean;
  busy: boolean;
  restore: (id: string) => void;
  open: () => void;
}) {
  return (
    <div className="page">
      <div className="title">
        <h1>Experiment history</h1>
        <span className="tag">{history.length} / 20 saved</span>
      </div>
      <p>
        Choose a local run to restore its configuration and replay. The most
        recent 20 runs are kept.
      </p>
      {skipped > 0 && (
        <p className="notice" role="status">
          Skipped {skipped} unreadable or incompatible experiment{" "}
          {skipped === 1 ? "file" : "files"}. Back up the data directory before
          restoring missing runs.
        </p>
      )}
      {failed && <button onClick={retry}>Refresh history</button>}
      <section>
        {busy ? (
          <div className="empty" role="status">
            Loading runs…
          </div>
        ) : !history.length ? (
          <div className="empty">
            <History />
            <h2>
              {failed || skipped ? "No readable runs" : "No recorded runs"}
            </h2>
            <p>Run a simulation to save your first experiment.</p>
            <button onClick={open}>Open playground</button>
          </div>
        ) : (
          <>
            {labels}
            {history.map((item) => (
              <RecordRow
                key={item.id}
                item={item}
                choose={() => restore(item.id)}
              />
            ))}
          </>
        )}
      </section>
    </div>
  );
}
