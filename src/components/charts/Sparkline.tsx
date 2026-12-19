import { m3 } from "@/theme/m3Tokens.generated";
import { OTHER } from "@/lib/chart/palette";

/**
 * Trend line for a stat tile: the series in the de-emphasis gray, the latest
 * point marked in the accent. Decorative: the tile's value carries the data.
 */
export function Sparkline({
  values,
  width = 120,
  height = 32,
  fluid = false,
}: {
  values: number[];
  width?: number;
  height?: number;
  /** Stretch horizontally to the container instead of a fixed width. */
  fluid?: boolean;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 0);
  const pad = 4;
  const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
  const y = (v: number) => height - pad - (max > 0 ? (v / max) * (height - pad * 2) : 0);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;

  return (
    <svg
      width={fluid ? "100%" : width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      style={{ display: "block", overflow: "visible" }}
    >
      <polyline
        points={points}
        fill="none"
        stroke={OTHER}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {/* End dot as a zero-length round-capped line: non-scaling strokes
          stay circular even when the fluid SVG is stretched. */}
      {[
        { color: m3.surfaceContainerLow, size: 12 },
        { color: m3.primary, size: 8 },
      ].map(({ color, size }) => (
        <line
          key={size}
          x1={x(last)}
          y1={y(values[last])}
          x2={x(last)}
          y2={y(values[last])}
          stroke={color}
          strokeWidth={size}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
