import { choices, groups, names, type Style } from "./model";
type Point = [number, number];
const colours = ["#4046ef", "#ea471b", "#008465"];
export default function Diagram({
  kind: k,
  cap,
  assigned,
  focus,
}: {
  kind: Style;
  cap: number[];
  assigned?: number[];
  focus: number | null;
}) {
  const lab = k === "a",
    book = k === "b",
    pop = k === "c",
    orbit = k === "d";
  const width = lab || pop ? 720 : 540;
  const height = lab ? 264 : pop ? 310 : 480;
  function polar(i: number, r: number): Point {
    const angle = ((i - 1) * Math.PI) / 3;
    return [270 + r * Math.cos(angle), 240 + r * Math.sin(angle)];
  }
  const person = (i: number): Point =>
    orbit ? polar(i, 203) : book ? [104, 45 + i * 78] : [60 + i * 120, 42];
  const group = (j: number): Point =>
    orbit
      ? polar(j * 2 + 0.5, 99)
      : book
        ? [395, 84 + j * 156]
        : [120 + j * 240, height - 48];
  const ink = (j: number) => (pop ? colours[j] : "currentColor");
  const edges = choices
    .flatMap((list, i) =>
      list.map((j, rank) => ({ i, j, rank, active: assigned?.[i] === j })),
    )
    .sort((a, b) => Number(a.active) - Number(b.active));
  return (
    <svg
      className="plot"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={names
        .map(
          (n, i) =>
            n +
            " — " +
            (assigned
              ? groups[assigned[i]]
              : choices[i].map((j) => groups[j]).join(" then ")),
        )
        .join(". ")}
    >
      {orbit && (
        <g fill="none" stroke="currentColor">
          {[60, 100, 152, 200, 225].map((r) => (
            <circle
              key={r}
              cx="270"
              cy="240"
              r={r}
              opacity=".35"
              strokeDasharray={r === 225 ? "1 5" : undefined}
            />
          ))}
          <path d="M20 240H520M270 0V480" opacity=".2" />
        </g>
      )}
      {edges.map(({ i, j, active, rank }) => {
        const [x, y] = person(i),
          [u, v] = group(j);
        const path = book
          ? `M${x} ${y} C235 ${y} 245 ${v} ${u} ${v}`
          : orbit
            ? `M${x} ${y} Q270 240 ${u} ${v}`
            : lab
              ? `M${x} ${y} V${76 + i * 9} L${u} ${v - 48} V${v}`
              : `M${x} ${y} C${x} 175 ${u} 120 ${u} ${v}`;
        return (
          <g
            key={i + "-" + j}
            opacity={
              focus !== null && focus !== i
                ? 0.09
                : active
                  ? 1
                  : assigned
                    ? 0.21
                    : rank
                      ? 0.36
                      : 0.8
            }
            fill="none"
            stroke={ink(j)}
          >
            {book &&
              active &&
              Array.from({ length: 12 }, (_, m) => (
                <path
                  key={m}
                  opacity=".52"
                  strokeWidth=".65"
                  d={`M${x} ${y} C${180 + m * 10} ${y - 64 + m * 11} ${320 - m * 9} ${v + 64 - m * 11} ${u} ${v}`}
                />
              ))}
            <path
              className={active ? "chosen" : ""}
              pathLength="1"
              d={path}
              strokeWidth={active ? (pop ? 14 : book ? 1.7 : 3) : pop ? 3 : 1.5}
              strokeDasharray={active ? undefined : ".022 .021"}
            />
          </g>
        );
      })}
      {names.map((n, i) => {
        const [x, y] = person(i);
        return (
          <g
            transform={`translate(${x} ${y})`}
            key={n}
            fill="currentColor"
            opacity={focus === null || focus === i ? 1 : 0.45}
          >
            {book ? (
              <>
                <text x="-25" y="6" textAnchor="end" fontSize="21">
                  {n}
                </text>
                <circle r="6" />
              </>
            ) : (
              <>
                <rect
                  x="-40"
                  y="-21"
                  width="80"
                  height="42"
                  rx={lab ? 1 : 22}
                  stroke="currentColor"
                  strokeWidth={pop ? 3 : 1}
                  fill={pop && assigned ? ink(assigned[i]) : "var(--paper)"}
                />
                <text
                  textAnchor="middle"
                  y="6"
                  fontSize="18"
                  fill={pop && assigned ? "white" : "currentColor"}
                >
                  {lab ? "P0" + (i + 1) : n}
                </text>
              </>
            )}
          </g>
        );
      })}
      {groups.map((g, j) => {
        const [x, y] = group(j);
        const label = assigned
          ? assigned.filter((a) => a === j).length + " / " + cap[j]
          : cap[j] + " seats";
        return (
          <g
            transform={`translate(${x} ${y})`}
            key={g}
            fill={ink(j)}
            textAnchor="middle"
          >
            {book ? (
              <>
                <circle r="14" fill="var(--paper)" stroke="currentColor" />
                <circle r="9" />
                <text x="26" y="0" textAnchor="start" fontSize="23">
                  {g}
                </text>
                <text x="26" y="24" textAnchor="start" fontSize="16">
                  {label}
                </text>
              </>
            ) : (
              <>
                {orbit ? (
                  <circle r="49" />
                ) : pop ? (
                  <rect
                    width="210"
                    height="86"
                    x="-105"
                    y="-43"
                    rx={[0, 43, 12][j]}
                  />
                ) : (
                  <rect width="174" height="68" x="-87" y="-34" />
                )}
                <g fill={pop ? "white" : "var(--paper)"}>
                  <text y="-3" fontSize={pop ? 25 : 18}>
                    {g}
                  </text>
                  <text y="20" fontSize="16">
                    {label}
                  </text>
                </g>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
