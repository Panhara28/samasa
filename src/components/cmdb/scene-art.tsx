import { useId } from "react";

const SKY: [string, string][] = [
  ["#0c6e83", "#f1d9a4"],
  ["#1c1433", "#8b5cf6"],
  ["#b9cdd3", "#e9eef0"],
  ["#2d8fb8", "#f0b429"],
  ["#14353a", "#e08a5b"],
];

/** Decorative artwork for business services, drawn in SVG so no image files are needed. */
export function SceneArt({ variant, className }: { variant: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const v = variant % SKY.length;
  const [a, b] = SKY[v];
  return (
    <svg
      aria-hidden
      viewBox="0 0 640 360"
      preserveAspectRatio="xMidYMid slice"
      className={className}
    >
      <defs>
        <linearGradient id={`s${id}`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <radialGradient id={`g${id}`} cx="0.75" cy="0.2" r="0.8">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <filter id={`b${id}`}>
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
      <rect width="640" height="360" fill={v === 3 ? a : `url(#s${id})`} />
      <rect width="640" height="360" fill={`url(#g${id})`} />
      {v === 0 && (
        <g fill="#0f7c90">
          <path opacity=".35" d="M0 250 Q90 205 170 240 T340 225 T500 245 T640 215 V360 H0Z" />
          <path opacity=".55" d="M0 290 Q120 235 220 280 T430 265 T640 270 V360 H0Z" />
          <path opacity=".9" d="M0 325 Q140 285 290 318 T640 305 V360 H0Z" />
        </g>
      )}
      {v === 1 && (
        <g>
          {Array.from({ length: 9 }, (_, i) => {
            const x = 20 + i * 70;
            const h = 200 + ((i * 37) % 90);
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={360 - h}
                  width="54"
                  height={h}
                  rx="4"
                  fill="#0d0a18"
                  opacity={0.6 + (i % 3) * 0.15}
                />
                {Array.from({ length: Math.floor(h / 18) }, (_, k) => (
                  <g key={k}>
                    <rect
                      x={x + 7}
                      y={368 - h + k * 18}
                      width="30"
                      height="3"
                      rx="1.5"
                      fill="#a78bfa"
                      opacity={((i + k) % 4) * 0.2 + 0.12}
                    />
                    <circle
                      cx={x + 45}
                      cy={369.5 - h + k * 18}
                      r="2"
                      fill={(i * k) % 7 === 3 ? "#f5b83d" : "#5eead4"}
                      opacity=".85"
                    />
                  </g>
                ))}
              </g>
            );
          })}
        </g>
      )}
      {v === 2 && (
        <g>
          <ellipse
            cx="330"
            cy="330"
            rx="210"
            ry="26"
            fill="#51666d"
            opacity=".35"
            filter={`url(#b${id})`}
          />
          {[0, 1, 2, 3, 4].map((i) => (
            <g
              key={i}
              transform={`translate(${215 + i * 34} ${70 + i * 22}) rotate(${-14 + i * 6})`}
            >
              <rect
                width="180"
                height="232"
                rx="6"
                fill={["#31545c", "#43707a", "#7d9ea5", "#d5e0e2", "#ffffff"][i]}
              />
              {i === 4 &&
                [0, 1, 2, 3, 4, 5].map((k) => (
                  <rect
                    key={k}
                    x="22"
                    y={34 + k * 26}
                    width={k === 5 ? 70 : 136}
                    height="6"
                    rx="3"
                    fill="#b9c9cd"
                  />
                ))}
            </g>
          ))}
        </g>
      )}
      {v === 3 && (
        <g>
          <rect y="196" width="640" height="164" fill="#d99a1c" />
          <rect y="186" width="640" height="11" fill="#f3e3c0" />
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              d={`M0 ${214 + i * 14}H640`}
              stroke="#b97d0d"
              strokeWidth="2"
              opacity=".5"
            />
          ))}
          <g stroke="#8a560a" strokeWidth="7" fill="none">
            <path d="M392 360 V120 M446 360 V120" />
            {Array.from({ length: 8 }, (_, i) => (
              <path key={i} d={`M392 ${146 + i * 28}H446`} />
            ))}
          </g>
        </g>
      )}
      {v === 4 && (
        <g fill="none" strokeWidth="22">
          {[250, 200, 150, 100, 50].map((r, i) => (
            <circle
              key={r}
              cx="450"
              cy="300"
              r={r}
              stroke={["#1c4a50", "#2d6a6a", "#c9744a", "#eba36d", "#f7d9b2"][i]}
              opacity=".85"
            />
          ))}
        </g>
      )}
    </svg>
  );
}
