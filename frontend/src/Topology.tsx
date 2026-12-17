import { useState, type CSSProperties } from "react";
import { Minus, Plus, Clock3, Maximize, Minimize, Network } from "lucide-react";
import { Hardware } from "./Hardware";
import { policies, replay, type Scenario, type Step } from "./model";
type Props = {
  scenario: Scenario;
  draft: Scenario;
  events: Step[];
  index: number;
  label: string;
  inspect: (i: number) => void;
  expanded: boolean;
  expand: () => void;
};

export function Topology({
  scenario,
  draft,
  events,
  index,
  label,
  inspect,
  expanded,
  expand,
}: Props) {
  const [zoom, scale] = useState(1);
  const { nodes, arrived } = replay(scenario, events, index);
  const current = events[index - 1];
  const positions = nodes.map(
    (_, i) =>
      50 +
      (i - (nodes.length - 1) / 2) *
        (nodes.length === 2 ? 48 : 100 / nodes.length),
  );
  const height = Math.max(344, nodes.length * 166);
  const sourceLabel = scenario.traffic
    ? scenario.traffic.count
    : scenario.arrivals?.length;
  return (
    <div className="topology">
      <div className="panel-title">
        <h2>
          <Network />
          Topology
        </h2>
        <span className="tag">{label}</span>
        <div className="tools push">
          <button
            type="button"
            className="icon"
            title="Zoom out"
            disabled={zoom <= 0.8}
            onClick={() => scale(+(zoom - 0.2).toFixed(1))}
          >
            <Minus />
          </button>
          <button
            type="button"
            title="Reset zoom"
            className="zoom"
            onClick={() => scale(1)}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="icon"
            title="Zoom in"
            disabled={zoom >= 1.6}
            onClick={() => scale(+(zoom + 0.2).toFixed(1))}
          >
            <Plus />
          </button>
          {document.fullscreenEnabled && (
            <button
              type="button"
              className="icon"
              title={expanded ? "Exit fullscreen" : "Fullscreen"}
              onClick={expand}
            >
              {expanded ? <Minimize /> : <Maximize />}
            </button>
          )}
        </div>
      </div>
      <div
        className="viewport"
        role="region"
        tabIndex={0}
        aria-label="Scrollable topology"
      >
        <div
          className="diagram"
          role="group"
          aria-label="Traffic flow"
          style={{ "--zoom": zoom, "--height": height + "px" } as CSSProperties}
        >
          <svg
            className="wires"
            viewBox="0 0 1000 500"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <Wire d="M170 250H480" active={!!current} x={330} y={250} />
            {nodes.map((node, i) => {
              const y = positions[i] * 5;
              return (
                <Wire
                  key={node.id}
                  d={`M480 250H560 C690 250 620 ${y} 750 ${y} H816`}
                  active={node.id === current?.server}
                  x={655}
                  y={(y + 250) / 2}
                />
              );
            })}
          </svg>
          <div className="device source-node">
            <Hardware kind="source" />
            <div className="caption">
              <strong>Traffic source</strong>
              <span>
                {arrived} / {sourceLabel} requests
              </span>
            </div>
          </div>
          <div className="device router-node">
            <Hardware kind="router" />
            <div className="caption">
              <strong>Load balancer</strong>
              <span>{policies[scenario.policy]}</span>
            </div>
          </div>
          {nodes.map((node, i) => {
            const pos = draft.servers.findIndex((n) => n.id === node.id);
            const details =
              (node.active ? "Serving #" + node.active : "Idle") +
              " · " +
              node.queue +
              " queued · " +
              node.completed +
              " completed · " +
              node.rejected +
              " rejected";
            return (
              <button
                key={node.id}
                type="button"
                className={
                  "device server-node " +
                  (node.id === current?.server ? "target" : "")
                }
                style={{ top: positions[i] + "%" }}
                disabled={pos < 0}
                aria-label={"Inspect " + node.id}
                aria-description={details}
                onClick={() => inspect(pos)}
              >
                <Hardware kind="server" />
                <div className="caption">
                  <strong>
                    <i className={"dot " + (node.active ? "success" : "")} />
                    {node.id}
                  </strong>
                  <span>
                    {node.active ? "Serving #" + node.active : "Idle"}
                    <span className="spacer"> · </span>
                    <b className={node.queue ? "warning" : ""}>
                      {node.queue} queued
                    </b>
                  </span>
                  <small className="node-counts">
                    {node.completed} done · {node.rejected} rejected
                  </small>
                </div>
              </button>
            );
          })}
        </div>
      </div>
      <div className="canvas-time">
        <Clock3 />
        {current?.timeMs ?? 0} ms
      </div>
    </div>
  );
}
function Wire({
  d,
  active,
  x,
  y,
}: {
  d: string;
  active: boolean;
  x: number;
  y: number;
}) {
  return (
    <g className={active ? "connected" : ""}>
      <path className="wire" d={d} vectorEffect="non-scaling-stroke" />
      {active && (
        <path className="pulse" d={d} vectorEffect="non-scaling-stroke" />
      )}
      <circle cx={x} cy={y} r="4" />
    </g>
  );
}
