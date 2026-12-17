import { useId } from "react";

// Each diagram can appear several times (including the lab picker). Namespace paint servers per instance.
export function Hardware({ kind }: { kind: "source" | "router" | "server" }) {
  const id = useId();
  const paint = (name: string) => "url(#" + id + name + ")";
  const accent =
    kind === "source" ? "#77aeff" : kind === "router" ? "#50f1dc" : "#86b9d3";
  const tile =
    "M-54 0 Q-58 -3 -53 -6 L-6 -30 Q0 -33 6 -30 L53 -6 Q58 -3 54 0 L6 25 Q0 28 -6 25 Z";
  const left =
    "M-56 -3 Q-56 -1 -53 1 L-6 26 Q-3 27 0 27 V40 Q-3 40 -6 39 L-53 14 Q-56 12 -56 10 Z";
  const plate = (y: number, scale: number, top: string, light = false) => (
    <g transform={`translate(0 ${y}) scale(${scale})`}>
      <path d={left} fill={paint("left")} />
      <path d={left} transform="scale(-1 1)" fill={paint("right")} />
      {light && (
        <path
          d="M-55 6 L-6 32 Q0 35 6 32 L55 6"
          fill="none"
          stroke={accent}
          strokeWidth="2.7"
        />
      )}
      <path
        d={tile}
        fill={paint(top)}
        stroke={light ? accent : "#849ebd"}
        strokeWidth={light ? 1.5 : 0.85}
      />
    </g>
  );
  return (
    <svg
      aria-hidden="true"
      viewBox="-75 -74 150 148"
      className={"hardware " + kind}
    >
      <defs>
        {Object.entries({
          left: ["#49617e", "#192a42"],
          right: ["#0f1c30", "#314960"],
          top: ["#5e7795", "#243852"],
          glass:
            kind === "source" ? ["#486dae", "#1c345f"] : ["#36b7bc", "#104654"],
          face: ["#3b516f", "#192b43"],
        }).map(([name, [a, b]]) => (
          <linearGradient
            id={id + name}
            key={name}
            x2="1"
            y2={name === "top" || name === "glass" ? "1" : "0"}
          >
            <stop stopColor={a} />
            <stop offset="1" stopColor={b} />
          </linearGradient>
        ))}
        <radialGradient id={id + "ball"} cx=".34" cy=".2" r=".8">
          <stop stopColor="#618fea" />
          <stop offset=".65" stopColor="#2c60b5" />
          <stop offset="1" stopColor="#102e64" />
        </radialGradient>
        <radialGradient id={id + "pool"}>
          <stop stopColor={accent} stopOpacity=".55" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cy="29" rx="75" ry="43" fill={paint("pool")} opacity=".45" />
      <path
        d={tile}
        transform="translate(0 23) scale(1.23)"
        fill={accent}
        fillOpacity=".05"
        stroke="currentColor"
        opacity=".45"
      />
      {kind === "server" ? (
        <>
          {plate(24, 0.97, "face")}
          {[12, -7, -26].map((y) => (
            <g key={y} transform={`translate(0 ${y}) scale(.89)`}>
              {plate(0, 1, "top")}
              <path
                d="M-55 11 L-6 37 Q0 40 6 37 L55 11 L55 15 L6 41 Q0 44 -6 41 L-55 15Z"
                fill="#091728"
              />
              <g transform="matrix(1 .53 0 1 -48 7)">
                <rect width="37" height="8" rx="2" fill="#0b1b30" />
                <circle cx="5" cy="4" r="2" fill="#58f9ce" />
                <circle cx="11" cy="4" r="1.4" fill="#68aefd" />
                <path d="M19 4h14" stroke="#55758d" strokeWidth="2" />
              </g>
              <g transform="matrix(1 -.53 0 1 10 26)">
                {Array.from({ length: 10 }, (_, i) => (
                  <path
                    key={i}
                    d={`M${i * 4} 0v8`}
                    stroke="#091725"
                    strokeWidth="2"
                  />
                ))}
              </g>
            </g>
          ))}
          <path
            d="M-30 -28L-4 -42Q0 -44 4 -42L30 -28L0 -13Z"
            fill="#7690ae"
            opacity=".3"
          />
          <path
            d="M-13 -28L0 -35L13 -28L0 -21Z"
            fill="none"
            stroke="#b6cede"
            strokeWidth="2"
          />
        </>
      ) : kind === "router" ? (
        <>
          {plate(20, 1, "face", true)}
          {plate(-1, 0.99, "glass")}
          {plate(-19, 1, "glass", true)}
          <g
            transform="translate(0 -22) scale(1 .61)"
            stroke="#d5fff9"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <path d="M-30 0H-12C0 0 0 -19 13 -19H27 M20 -26L28 -19L20 -12 M-12 0C0 0 0 19 13 19H27 M20 12L28 19L20 26" />
          </g>
          <path d="M-39 13l14 7m4 2 7 4" stroke="#54e6d7" strokeWidth="2.5" />
        </>
      ) : (
        <>
          {plate(18, 0.98, "glass", true)}
          <ellipse
            cy="13"
            rx="37"
            ry="17"
            fill="#112956"
            stroke="#659fff"
            strokeWidth="1.5"
          />
          <g
            transform="translate(0 -21) rotate(-18)"
            stroke="#a2d2ff"
            strokeWidth="1.5"
            fill="none"
          >
            <circle r="37" fill={paint("ball")} strokeWidth="2" />
            <ellipse rx="17" ry="37" />
            <ellipse rx="30" ry="37" opacity=".5" />
            <path d="M-37 0 Q0 15 37 0 M-32 -19 Q0 -7 32 -19 M-30 22 Q0 32 30 22" />
            <path
              d="M-34 -12C-81 22 -35 39 25 6 C55 -11 56 -30 34 -21"
              strokeWidth="2"
              stroke="#83b9ff"
            />
            <circle cx="34" cy=".5" r="3" fill="white" />
            <circle cx="-40" cy="20" r="3" fill="#fff" />
          </g>
        </>
      )}
    </svg>
  );
}
