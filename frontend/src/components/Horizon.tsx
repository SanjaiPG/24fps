// Layered ridgelines with deterministic detail, scaled to fill the hero.
function noise(i: number) {
  return Math.abs(Math.sin(i * 431.18) * 13546) % 1;
}
function ridge(points: number[], seed: number) {
  return Array.from({ length: 601 }, (_, i) => {
    const x = (i / 601) * (points.length - 1),
      j = Math.floor(x);
    const y =
      points[j] +
      (points[j + 1] - points[j]) * (x - j) +
      Math.sin(i * 0.21 + seed) * 4 +
      Math.sin(i * 0.053) * 7 +
      noise(i + seed) * 4;
    return i * 2 + "," + y.toFixed(1);
  }).join(" ");
}
const layers = [
  [260, 290, 280, 330, 304, 326, 356, 310, 344, 312, 330, 300, 306],
  [310, 323, 323, 355, 327, 355, 368, 364, 384, 350, 342, 328, 337],
  [334, 356, 345, 390, 381, 414, 394, 406, 410, 384, 385, 355, 306],
  [360, 390, 390, 410, 425, 417, 438, 448, 428, 441, 404, 391, 341],
  [411, 449, 442, 461, 434, 456, 484, 473, 498, 450, 435, 420, 397],
  [430, 480, 473, 490, 515, 491, 504, 540, 519, 491, 475, 464, 416],
];
export function Horizon() {
  return (
    <svg
      className="horizon"
      viewBox="0 0 1200 580"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <defs>
        <radialGradient id="sky" cx=".73" cy=".61" r=".67">
          <stop stopColor="#ffbd75" />
          <stop offset=".23" stopColor="#d75e48" />
          <stop offset=".49" stopColor="#602d43" />
          <stop offset=".78" stopColor="#201b30" />
          <stop offset="1" stopColor="#12121d" />
        </radialGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#fff2bb" />
          <stop offset="1" stopColor="#ff995c" />
        </linearGradient>
        <filter id="grain">
          <feTurbulence
            baseFrequency=".65"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
      </defs>
      <rect width="1200" height="580" fill="url(#sky)" />
      {Array.from({ length: 190 }, (_, i) => (
        <circle
          key={i}
          cx={noise(i) * 1200}
          cy={noise(i + 92) * 260}
          r={noise(i + 31) * 1.1}
          opacity={noise(i + 6) * 0.88}
          fill="white"
        />
      ))}
      <circle cx="873" cy="268" r="106" fill="url(#sun)" />
      <g stroke="#442538" strokeWidth="2" fill="none">
        <path d="M695 237q7 0 10 5q3-7 11-9M719 222q5 0 7 3q3-4 8-5M676 226q4 0 6 3q2-4 7-5" />
      </g>
      {layers.map((l, i) => (
        <polygon
          key={i}
          points={"0,600 " + ridge(l, i * 12) + " 1200,600"}
          fill={
            ["#b55750", "#934253", "#673148", "#42223b", "#24182e", "#100f1b"][
              i
            ]
          }
        />
      ))}
      <rect
        width="100%"
        height="100%"
        filter="url(#grain)"
        opacity=".12"
        style={{ mixBlendMode: "overlay" }}
      />
    </svg>
  );
}
