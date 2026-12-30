import Link from "next/link";
import { solve, titles, type Style } from "./model";
import Plates, { variants, type Variant } from "./Plates";
const numbers = Array.from({ length: 36 }, (_, i) => i);
function Cover({ k }: { k: Style }) {
  return (
    <svg viewBox="0 0 520 200" aria-hidden="true">
      {k === "a" && (
        <g fill="none" stroke="currentColor">
          {numbers.slice(0, 12).map((i) => (
            <g key={i}>
              <path
                d={`M64 ${23 + i * 14} H145 L${215 + i * 4} ${[48, 100, 152][i % 3]} H456`}
                opacity=".48"
              />
              <circle cx="64" cy={23 + i * 14} r="3" fill="currentColor" />
            </g>
          ))}
          {[48, 100, 152].map((y) => (
            <circle key={y} cx="456" cy={y} r="9" fill="currentColor" />
          ))}
        </g>
      )}
      {k === "b" && (
        <g fill="none" stroke="currentColor" strokeWidth=".85">
          {numbers.map((i) => (
            <ellipse
              key={i}
              cx="260"
              cy="100"
              rx={190 - i * 3}
              ry={56 + i}
              transform={`rotate(${i * 1.6 - 18} 260 100)`}
            />
          ))}
        </g>
      )}
      {k === "c" &&
        numbers.slice(0, 10).map((i) => (
          <g
            key={i}
            transform={`translate(${92 + (i % 5) * 84} ${i < 5 ? 58 : 142})`}
            fill={["#ff592f", "#4244f4", "#ffbd12", "#00986c"][i % 4]}
          >
            {i % 3 === 0 ? (
              <circle r="42" />
            ) : i % 3 === 1 ? (
              <path d="M-42 42V-42A84 84 0 0 1 42 42Z" />
            ) : (
              <path d="M0 -42L42 0 0 42 -42 0Z" />
            )}
          </g>
        ))}
      {k === "d" && (
        <g transform="rotate(-17 260 100)">
          {[70, 110, 150, 190, 230].map((r, i) => (
            <g key={r}>
              <ellipse
                cx="260"
                cy="100"
                rx={r}
                ry={r * 0.36}
                stroke="currentColor"
                fill="none"
              />
              <circle
                cx={260 + r * Math.cos(i * 4)}
                cy={100 + r * 0.36 * Math.sin(i * 4)}
                r={7 + i}
                fill="currentColor"
              />
            </g>
          ))}
          <circle cx="260" cy="100" r="24" fill="currentColor" />
        </g>
      )}
    </svg>
  );
}
export default function Page() {
  return (
    <main className="gallery">
      <header>
        <strong>↗ optivect</strong>
        <span>Design studies / 01–07</span>
      </header>
      <h1>Landing page concepts</h1>
      <p>Explore seven ways to match six people to three workshops.</p>
      <section className="editions">
        {(Object.keys(variants) as Variant[]).map((v) => (
          <Link key={v} href={"/concepts/" + v}>
            <div className="b">
              <Plates
                v={v}
                cap={[2, 2, 2]}
                assignment={solve([2, 2, 2], false)?.assignment}
              />
            </div>
            <h2>
              <small>{v.toUpperCase()}</small>
              {variants[v]} <span>↗</span>
            </h2>
          </Link>
        ))}
      </section>
      <section>
        {(Object.keys(titles) as Style[]).map((k) => (
          <Link key={k} href={"/concepts/" + k}>
            <div className={k}>
              <Cover k={k} />
            </div>
            <h2>
              <small>{k.toUpperCase()}</small>
              {titles[k]} <span>↗</span>
            </h2>
          </Link>
        ))}
      </section>
    </main>
  );
}
