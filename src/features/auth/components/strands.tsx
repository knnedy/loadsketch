import "./strands.css";

const LINES = 34;
const STEP = 15;
const INNER = 70;
// The corner every line bends around.
const X = 740;
const Y = 380;

// Down, around the corner and out to the right, like the link in the logo.
const bend = (radius: number) =>
  `M${X - radius} -40V${Y}A${radius} ${radius} 0 0 0 ${X} ${Y + radius}H1700`;

const lines = Array.from({ length: LINES }, (_, index) => ({
  path: bend(INNER + index * STEP),
  // Brightest in the middle of the bundle, and gone at both edges.
  strength: Math.sin((Math.PI * (index + 1)) / (LINES + 1)) ** 1.4,
}));

const LIGHTS = [
  { line: 5, seconds: 11, wait: -2 },
  { line: 10, seconds: 8, wait: -5 },
  { line: 14, seconds: 9.5, wait: -1 },
  { line: 17, seconds: 7, wait: -4 },
  { line: 21, seconds: 10, wait: -8 },
  { line: 26, seconds: 12, wait: -6 },
];

// Traffic on its way through a link, only there to be looked at. Each light is
// three dashes that end together, so it has a tail.
export function Strands({ moving = false, fit = "xMidYMid" }: { moving?: boolean; fit?: "xMidYMid" | "xMinYMid" }) {
  return (
    <svg aria-hidden viewBox="0 0 1600 1000" preserveAspectRatio={`${fit} slice`} className="strands">
      {/* Not `opacity`: a layer for each line makes Chromium draw dark patches. */}
      {lines.map(({ path, strength }) => (
        <path key={path} d={path} className="strand" strokeOpacity={(0.08 + strength * 0.62).toFixed(3)} />
      ))}
      {LIGHTS.map(({ line, seconds, wait }) => (
        <g key={line}>
          {["9 91", "0.01 4 5 90.99", "0.01 7 2 90.99"].map((dash) => (
            <path
              key={dash}
              d={lines[line].path}
              pathLength={100}
              className={moving ? "strand-light strand-moving" : "strand-light"}
              strokeDasharray={dash}
              style={{ animationDuration: `${seconds}s`, animationDelay: `${wait}s`, strokeDashoffset: line * 7 }}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
