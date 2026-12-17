import { memo, useId } from "react";
import { Hardware } from "./Hardware";

// A conceptual cutaway. Paths and lights are static, never observations.
export const CloudScene = memo(function CloudScene() {
  const id = useId();
  const fill = (name: string) => "url(#" + id + name + ")";
  const cloud =
    "M-77 40C-121 37-120-33-76-35C-64-90 20-95 37-41C63-52 85-36 86-11C128-7 119 48 88 47L-77 40Z";
  const plate =
    "M-59 -1Q-63 -4 -57 -7L-14 -27Q-10 -29 -5 -27L56 -4Q63 -1 58 2L14 25Q10 27 4 25Z";
  function rack(x: number, y: number, units: number) {
    return (
      <g transform={"translate(" + x + " " + y + ")"}>
        <ellipse cx="10" cy="17" rx="85" ry="26" fill={fill("shade")} />
        <path
          d={plate}
          transform="translate(0 5) scale(1.14)"
          fill={fill("glass")}
          opacity=".7"
          stroke="var(--art-edge)"
        />
        {Array.from({ length: units }, (_, i) => (
          <g key={i} transform={"translate(0 " + -i * 24 + ")"}>
            <path
              d="M-61 -23L10 6V27L-58 0Q-61 -1 -61 -5Z"
              fill={fill("front")}
              stroke="#383555"
            />
            <path d="M10 6L60 -20V-3Q60 2 56 4L10 27Z" fill={fill("side")} />
            <path
              d={plate}
              transform="translate(0 -21)"
              fill={fill("top")}
              stroke="#d9ddff"
              strokeWidth="1.3"
            />
            <g transform="matrix(1 .39 0 1 -55 -17)">
              <rect
                width="59"
                height="13"
                rx="2.5"
                fill="#161b38"
                stroke="#9196c0"
              />
              <rect x="4" y="4" width="20" height="2" rx="1" fill="#737aab" />
              <rect x="4" y="8" width="13" height="1" fill="#545a87" />
              {[0, 1, 2].map((j) => (
                <circle
                  key={j}
                  cx={40 + j * 7}
                  cy="6"
                  r="1.85"
                  fill={j === 1 ? "#ffc16d" : j === 2 ? "#ff8640" : "#9af7df"}
                />
              ))}
            </g>
            <g
              transform="matrix(1 -.5 0 1 18 6)"
              stroke="#222642"
              strokeWidth="1.8"
            >
              {Array.from({ length: 12 }, (_, j) => (
                <path key={j} d={"M" + j * 3 + " 0v11"} />
              ))}
            </g>
            <path d="M11 6V25" stroke="#f0ac92" strokeWidth="1.4" />
          </g>
        ))}
        <g transform={"translate(0 " + -units * 24 + ")"}>
          <path d="M-27 -3l20 -10 33 13-19 10Z" fill="#fff" opacity=".23" />
          <path
            d="M-13 -3l8 -4 14 6-8 4Z"
            fill="none"
            stroke="white"
            strokeWidth="1.6"
          />
        </g>
      </g>
    );
  }
  return (
    <svg
      className="scene"
      role="img"
      aria-label="Illustration of a cloud, client, load balancer and three connected server racks"
      viewBox="0 0 600 460"
    >
      <defs>
        {Object.entries({
          top: ["#f5f6ff", "#b7c5f6", "#8992d8"],
          front: ["#626b9b", "#363e6c", "#262949"],
          side: ["#929ad7", "#576095", "#3a3b6e"],
          glass: ["#eeeaff", "#adb9ff", "#ffc191"],
          panel: ["#484982", "#727fc3", "#bfbfff"],
          haze: ["var(--cloud)", "var(--sky)", "#f6a673"],
          light: ["var(--art-edge)", "var(--sky)", "#fdb577"],
          gold: ["#fffad9", "#ffb355", "#f96a1c"],
          rim: ["#ffb558", "#ffd674", "#e96929"],
        }).map(([key, stops]) => (
          <linearGradient key={key} id={id + key} x1="0" x2=".62" y2="1">
            {stops.map((c, i) => (
              <stop key={i} offset={i / 2} stopColor={c} />
            ))}
          </linearGradient>
        ))}
        <radialGradient id={id + "shade"}>
          <stop stopColor="#4d357e" stopOpacity=".43" />
          <stop offset="1" stopColor="#4d357e" stopOpacity="0" />
        </radialGradient>
        <pattern
          id={id + "floor"}
          width="92"
          height="42"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 21 46 0 92 21 46 42Z"
            fill="none"
            stroke="var(--art)"
            opacity=".26"
          />
        </pattern>
        <radialGradient id={id + "fade"}>
          <stop offset=".45" stopColor="white" />
          <stop offset="1" stopColor="black" />
        </radialGradient>
        <mask id={id + "edge"}>
          <ellipse cx="309" cy="313" rx="314" ry="155" fill={fill("fade")} />
        </mask>
      </defs>
      <rect
        width="600"
        height="460"
        fill={fill("floor")}
        mask={"url(#" + id + "edge)"}
      />
      <g
        stroke="var(--art)"
        fill="none"
        opacity=".55"
        strokeDasharray="4 6"
        strokeWidth="1.5"
      >
        <path d="M105 222V136L230 78M303 407l-37 18-75-34M415 121l108 48v75M195 256l-96 47 159 76M400 392l159-79v-37" />
      </g>
      {[
        [105, 136],
        [523, 169],
        [266, 425],
        [99, 303],
        [559, 276],
      ].map(([x, y]) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="4"
          fill="var(--surface)"
          stroke="var(--art)"
        />
      ))}
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        {[
          "M295 141V226",
          "M248 238L123 298",
          "M288 245V349",
          "M349 237L485 300",
          "M340 214L453 161",
        ].map((d) => (
          <g key={d}>
            <path
              d={d}
              stroke="var(--artglow)"
              opacity=".18"
              strokeWidth="13"
            />
            <path d={d} stroke="#e88222" strokeWidth="5" />
            <path d={d} stroke="#ffe09c" strokeWidth="2" />
          </g>
        ))}
      </g>
      <g transform="translate(472 159) scale(.78)">
        <ellipse cy="22" rx="81" ry="22" fill={fill("shade")} />
        <g transform="matrix(1 .4 0 1 -33 -81)">
          <rect
            width="94"
            height="65"
            rx="6"
            fill={fill("side")}
            stroke="#eef0ff"
            strokeWidth="2"
          />
          <rect x="6" y="5" width="82" height="54" rx="3" fill="#20264d" />
          <path
            d="M19 23l8 6-8 6m14 0h18"
            fill="none"
            stroke="#fcb771"
            strokeWidth="3"
          />
        </g>
        <path
          d="M-34 -17L60 20 18 42-77 4Z"
          fill={fill("top")}
          stroke="#d7dbff"
          strokeWidth="2"
        />
        <path d="M-31 -13L48 19 25 30-55 -1Z" fill="#61679e" />
        <path d="M-78 4l96 38 43-22v6L18 48-78 10Z" fill={fill("side")} />
      </g>
      <g transform="translate(289 96) rotate(-6)">
        <path
          d={cloud}
          transform="translate(27 7)"
          fill={fill("panel")}
          stroke="var(--art-edge)"
          strokeWidth="2"
        />
        <path d={cloud} transform="translate(14 4)" fill={fill("light")} />
        <path
          d={cloud}
          fill={fill("haze")}
          stroke="var(--art-edge)"
          strokeWidth="2.5"
        />
        <path
          d="M-99 21Q-129 -24-73-34Q-54-81-15-73"
          fill="none"
          stroke="#fff"
          strokeWidth="4"
          opacity=".55"
        />
        <path
          d="M-20 -2l21-12L22 -2M-20 9 1-3 22 9M-20 20 1 8 22 20"
          stroke="#fff9ea"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g transform="translate(297 222) scale(.88)">
        {[10, 0, -10].map((y) => (
          <path
            d={plate}
            key={y}
            transform={"translate(0 " + y + ")"}
            fill={y === -10 ? fill("gold") : fill("side")}
            stroke="#ffe2b6"
            strokeWidth="1.6"
          />
        ))}
        <path
          d="M-21-16L0-7 21-18M0-7 -8-3"
          stroke="#fff"
          fill="none"
          strokeWidth="3"
        />
        {[
          [-21, -16],
          [21, -18],
          [-8, -3],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4" fill="white" />
        ))}
      </g>
      {rack(120, 294, 4)}
      {rack(484, 300, 3)}
      {rack(289, 379, 4)}
      <g fill="var(--accent)">
        {[
          [145, 84],
          [408, 58],
          [403, 328],
          [62, 184],
        ].map(([x, y]) => (
          <path
            key={x}
            transform={"translate(" + x + " " + y + ")"}
            d="M0-7Q0 0 7 0Q0 0 0 7Q0 0-7 0Q0 0 0-7"
          />
        ))}
      </g>
    </svg>
  );
});

export const MissionArt = memo(function MissionArt({ id }: { id: string }) {
  if (id.startsWith("incident-")) {
    const points: Record<string, string[][]> = {
      failure: [
        ["B up", "Eligible"],
        ["B down", "Eligible"],
        ["Assignment", "Failed"],
      ],
      detection: [
        ["Crash", "B down"],
        ["Probe", "Failure"],
        ["Routing", "Exclude B"],
      ],
      routing: [
        ["A · 10 ms", "Idle"],
        ["B · 100 ms", "Busy"],
      ],
      surge: [
        ["8 arrivals", "At 0 ms"],
        ["2 active", "6 waiting"],
        ["4 waves", "20 ms each"],
      ],
      recovery: [
        ["B up", "Excluded"],
        ["Probes", "Pass streak"],
        ["Routing", "Re-admit B"],
      ],
      finale: [
        ["Baseline", "A and B"],
        ["B stopped", "A only"],
        ["Restart", "Verify B"],
      ],
    };
    const labels = points[id.slice(9)];
    return (
      <div
        className={"diagram incident-art " + id}
        role="img"
        aria-label={labels.map((row) => row.join(", ")).join(". Then ")}
      >
        {labels.map(([title, status]) => (
          <span className="diagram-point" key={title}>
            <Hardware
              kind={
                title === "8 arrivals"
                  ? "source"
                  : title === "Probe" ||
                      title === "Routing" ||
                      title === "Probes"
                    ? "router"
                    : "server"
              }
            />
            {title}
            <small
              className={
                status === "Failed" ||
                title === "B down" ||
                title === "B stopped"
                  ? "danger"
                  : "muted"
              }
            >
              {status}
            </small>
          </span>
        ))}
      </div>
    );
  }
  const two = !["first", "overload"].includes(id);
  return (
    <div
      className={"diagram " + id}
      role="img"
      aria-label={
        two
          ? "Traffic routed to two workers"
          : id === "overload"
            ? "Requests waiting for a single worker"
            : "A client and one server"
      }
    >
      <Hardware kind="source" />
      <div className="link">
        {id === "first" && (
          <>
            <span>Request</span>
            <b className="return-link">Response</b>
          </>
        )}
        {id === "overload" && <span>1 2 3</span>}
      </div>
      {two && (
        <>
          <Hardware kind="router" />
          <svg
            className="fork"
            viewBox="0 0 56 90"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M0 45H14Q28 45 28 31V18Q28 6 40 6H56M14 45Q28 45 28 59V72Q28 84 40 84H56" />
          </svg>
        </>
      )}
      <div className="targets">
        <Hardware kind="server" />
        {two && <Hardware kind="server" />}
      </div>
    </div>
  );
});
