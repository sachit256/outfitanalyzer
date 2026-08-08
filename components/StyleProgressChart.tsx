import React from "react";
import { useTheme } from "@/context/ThemeContext";
import Svg, {
  Path, Circle, Defs, LinearGradient, Stop,
  Line, Text as SvgText,
} from "react-native-svg";

export type MonthPoint = { label: string; avg: number; count: number };

const PAD_L = 10;
const PAD_R = 10;
const PAD_T = 22;
const PAD_B = 30;
const PLOT_H = 110;

function yPos(val: number, min: number, max: number): number {
  const range = max - min || 1;
  return PAD_T + (1 - (val - min) / range) * PLOT_H;
}

function smoothPath(pts: { x: number; y: number }[]): string {
  if (!pts.length) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], c = pts[i];
    const dx = (c.x - p.x) / 2.8;
    d += ` C ${p.x + dx} ${p.y}, ${c.x - dx} ${c.y}, ${c.x} ${c.y}`;
  }
  return d;
}

export default function StyleProgressChart({
  data,
  width,
}: {
  data: MonthPoint[];
  width: number;
}) {
  const { colors } = useTheme();
  if (!data.length || width < 10) return null;

  const totalH  = PLOT_H + PAD_T + PAD_B;
  const innerW  = width - PAD_L - PAD_R;
  const scores  = data.map(d => d.avg);
  const minVal  = Math.max(0, Math.min(...scores) - 1.5);
  const maxVal  = Math.min(10, Math.max(...scores) + 1.5);
  const step    = data.length > 1 ? innerW / (data.length - 1) : 0;

  const pts = data.map((_, i) => ({
    x: PAD_L + (data.length > 1 ? i * step : innerW / 2),
    y: yPos(data[i].avg, minVal, maxVal),
  }));

  const linePath = smoothPath(pts);
  const areaPath = pts.length > 1
    ? `${linePath} L ${pts[pts.length - 1].x} ${totalH - PAD_B} L ${pts[0].x} ${totalH - PAD_B} Z`
    : "";

  // Horizontal grid lines at 25 / 50 / 75% of plot height
  const gridY = [0.25, 0.5, 0.75].map(f => PAD_T + f * PLOT_H);

  return (
    <Svg width={width} height={totalH}>
      <Defs>
        <LinearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0"   stopColor={colors.primary} stopOpacity="0.30" />
          <Stop offset="1"   stopColor={colors.primary} stopOpacity="0.01" />
        </LinearGradient>
      </Defs>

      {/* Grid lines */}
      {gridY.map((gy, i) => (
        <Line
          key={i}
          x1={PAD_L} y1={gy} x2={width - PAD_R} y2={gy}
          stroke="#1E1E1E" strokeWidth="1"
        />
      ))}

      {/* Baseline */}
      <Line
        x1={PAD_L} y1={totalH - PAD_B}
        x2={width - PAD_R} y2={totalH - PAD_B}
        stroke="#2A2A2A" strokeWidth="1"
      />

      {/* Area fill */}
      {!!areaPath && <Path d={areaPath} fill="url(#areaGrad)" />}

      {/* Line */}
      {!!linePath && (
        <Path
          d={linePath}
          stroke={colors.primary}
          strokeWidth="2.2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Dots + score labels + month labels */}
      {pts.map((p, i) => {
        const isLast = i === pts.length - 1;
        return (
          <React.Fragment key={i}>
            {/* Outer glow ring on last point */}
            {isLast && (
              <Circle
                cx={p.x} cy={p.y} r={9}
                fill={colors.primary}
                fillOpacity="0.18"
              />
            )}
            {/* Dot */}
            <Circle
              cx={p.x} cy={p.y} r={isLast ? 5.5 : 4}
              fill={isLast ? colors.primary : colors.bg}
              stroke={colors.primary}
              strokeWidth="2.2"
            />
            {/* Score above dot */}
            <SvgText
              x={p.x} y={p.y - 12}
              fill={isLast ? colors.primary : "#7A6030"}
              fontSize={isLast ? "11" : "10"}
              fontWeight="700"
              textAnchor="middle"
            >
              {data[i].avg.toFixed(1)}
            </SvgText>
            {/* Month label below baseline */}
            <SvgText
              x={p.x} y={totalH - 8}
              fill={isLast ? colors.primary : colors.textMuted}
              fontSize="9"
              fontWeight={isLast ? "700" : "600"}
              textAnchor="middle"
            >
              {data[i].label}
            </SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}
