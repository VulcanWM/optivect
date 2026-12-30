import { names, groups, choices } from "./model";
export const variants = {
  b1: "Refined editorial",
  b2: "Editorial meets computational colour",
  b3: "Mathematical experimentation",
};
export type Variant = keyof typeof variants;
const colors = ["#275f91", "#ad4a29", "#007265"];
export default function Plates({
  v,
  cap,
  assignment: a,
}: {
  v: Variant;
  cap: number[];
  assignment?: number[];
}) {
  const wheel = v === "b3",
    colour = v === "b2";
  const order = names.map((_, i) => i);
  if (a && !colour) order.sort((i, j) => a[i] - a[j]);
  const used = groups.map((_, j) => a?.filter((g) => g === j).length ?? 0);
  function angle(index: number) {
    return ((index - 1.5) * Math.PI) / 3;
  }
  function person(i: number) {
    const t = angle(order.indexOf(i));
    return wheel
      ? [270 + 191 * Math.cos(t), 224 + 191 * Math.sin(t)]
      : [96, 38 + order.indexOf(i) * 58];
  }
  function target(j: number) {
    const t = angle(2 * j + 0.5);
    return wheel
      ? [270 + 90 * Math.cos(t), 224 + 90 * Math.sin(t)]
      : [382, 67 + j * 116];
  }
  return (
    <svg
      className="plate"
      viewBox={wheel ? "0 0 540 448" : "0 0 540 366"}
      role="img"
      aria-label={names
        .map(
          (n, i) =>
            n +
            " — " +
            (a
              ? groups[a[i]]
              : choices[i].map((j) => groups[j]).join(" then ")),
        )
        .join(". ")}
    >
      {wheel && (
        <g fill="none" stroke="currentColor" opacity=".44">
          <circle cx="270" cy="224" r="191" />
          <circle cx="270" cy="224" r="175" strokeDasharray="1 6" />
          <circle cx="270" cy="224" r="90" />
          {Array.from({ length: 72 }, (_, i) => (
            <path
              key={i}
              transform={"rotate(" + i * 5 + " 270 224)"}
              d={i % 6 ? "M270 24v5" : "M270 18v11"}
            />
          ))}
        </g>
      )}
      {names.map((name, i) =>
        choices[i].map((j, r) => {
          const [x, y] = person(i),
            [u, w] = target(j);
          const selected = a?.[i] === j;
          const ink = colour ? colors[j] : "currentColor";
          const d = wheel
            ? `M${x} ${y} Q${270 + (x - 270) * 0.43 - (y - 224) * 0.26} ${224 + (y - 224) * 0.43 + (x - 270) * 0.26} ${u} ${w}`
            : `M${x} ${y} C225 ${y} 259 ${w} ${u} ${w}`;
          return (
            <g
              key={name + j}
              fill="none"
              stroke={ink}
              className={a ? (selected ? "kept" : "discarded") : "possible"}
              opacity={a ? Number(selected) : r ? 0.48 : 1}
            >
              {colour && selected && (
                <path d={d} stroke="var(--sheet)" strokeWidth="14" />
              )}
              <path
                d={d}
                strokeWidth={
                  selected ? (colour ? 8 : wheel ? 3 : 2) : r ? 1.4 : 2
                }
                strokeDasharray={selected ? undefined : r ? "3 6" : "8 4"}
              />
              {colour && selected && (
                <path d={d} stroke="var(--sheet)" strokeWidth="1.4" />
              )}
            </g>
          );
        }),
      )}
      {names.map((name, i) => {
        const [x, y] = person(i);
        const rank = a ? choices[i].indexOf(a[i]) + 1 : null;
        return (
          <g
            key={name}
            className="moving"
            style={{ transform: `translate(${x}px,${y}px)` }}
          >
            {wheel && (
              <circle r="29" fill="var(--sheet)" stroke="currentColor" />
            )}
            <text
              x={wheel ? 0 : -23}
              y={wheel && rank ? 0 : 7}
              textAnchor={wheel ? "middle" : "end"}
            >
              {name}
            </text>
            {!wheel && (
              <circle
                r={colour ? 8 : 5}
                fill={colour && a ? colors[a[i]] : "currentColor"}
              />
            )}
            {rank && (
              <text
                className="rank"
                textAnchor="middle"
                x={wheel ? 0 : 27}
                y={wheel ? 16 : -10}
              >
                {rank === 1 ? "1st" : "2nd"}
              </text>
            )}
          </g>
        );
      })}
      {groups.map((name, j) => {
        const [x, y] = target(j);
        return (
          <g
            key={name}
            transform={`translate(${x} ${y})`}
            fill={colour ? colors[j] : "currentColor"}
            textAnchor={wheel ? "middle" : "start"}
          >
            {wheel ? (
              <circle r="48" fill="#214e3e" />
            ) : (
              <g stroke="var(--sheet)" strokeWidth="3">
                {colour && j === 1 ? (
                  <rect x="-13" y="-13" width="26" height="26" />
                ) : colour && j === 2 ? (
                  <path d="M0 -18L18 0 0 18 -18 0Z" />
                ) : (
                  <circle r={colour ? 15 : 10} />
                )}
              </g>
            )}
            <g fill={wheel ? "var(--sheet)" : undefined}>
              <text x={wheel ? 0 : 26} y="-3" fontSize={wheel ? 19 : 24}>
                {name}
              </text>
              <text className="capacity" x={wheel ? 0 : 26} y="19">
                {a ? used[j] + " / " + cap[j] : cap[j] + " seats"}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
