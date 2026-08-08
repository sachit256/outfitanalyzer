import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Svg, { Circle, Line, Polygon, Text as SvgText } from "react-native-svg";
import { useTheme } from "@/context/ThemeContext";

const ND = Platform.OS !== "web";
const ACircle = Animated.createAnimatedComponent(Circle);

// ── CountUpText ───────────────────────────────────────────────────────────────

type CountUpProps = {
  value: number;
  decimals?: number;
  suffix?: string;
  duration?: number;
  delay?: number;
  style?: StyleProp<TextStyle>;
};

/** Number that counts up from 0 to `value` on mount. */
export function CountUpText({
  value,
  decimals = 0,
  suffix = "",
  duration = 1100,
  delay = 200,
  style,
}: CountUpProps) {
  const { colors } = useTheme();
  const anim = useRef(new Animated.Value(0)).current;
  const [txt, setTxt] = useState((0).toFixed(decimals));

  useEffect(() => {
    const id = anim.addListener(({ value: v }) => setTxt(v.toFixed(decimals)));
    Animated.timing(anim, {
      toValue: value,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => anim.removeListener(id);
  }, [anim, value, decimals, duration, delay]);

  return <Text style={style}>{txt}{suffix}</Text>;
}

// ── ScoreRing ─────────────────────────────────────────────────────────────────

type ScoreRingProps = {
  /** 0..1 fill of the ring. */
  progress: number;
  color: string;
  size?: number;
  stroke?: number;
  delay?: number;
  /** Centered content (score text etc.). */
  children?: React.ReactNode;
};

/** Circular gauge that sweeps from 0 to `progress` on mount. */
export function ScoreRing({
  progress,
  color,
  size = 110,
  stroke = 9,
  delay = 200,
  children,
}: ScoreRingProps) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: Math.max(0, Math.min(1, progress)),
      duration: 1100,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [anim, progress, delay]);

  const dashOffset = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, 0],
  });

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg
        width={size}
        height={size}
        style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}
      >
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.cardBorder}
          strokeWidth={stroke}
          fill="none"
        />
        <ACircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
      </Svg>
      {children}
    </View>
  );
}

// ── RadarChart ────────────────────────────────────────────────────────────────

type RadarChartProps = {
  labels: string[];
  /** 0..1 per axis, same length as labels. */
  values: number[];
  size?: number;
  color?: string;
};

/** Spider chart with grid rings; the value polygon blooms out from the center. */
export function RadarChart({ labels, values, size = 280, color }: RadarChartProps) {
  const { colors } = useTheme();
  const strokeColor = color ?? colors.primary;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 34;
  const n = Math.max(labels.length, 1);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 900,
      delay: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: ND,
    }).start();
  }, [anim]);

  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, r: number) => ({
    x: cx + r * Math.cos(angle(i)),
    y: cy + r * Math.sin(angle(i)),
  });
  const ringPoints = (f: number) =>
    labels.map((_, i) => { const p = pt(i, radius * f); return `${p.x},${p.y}`; }).join(" ");
  const valuePoints = values
    .map((v, i) => {
      const p = pt(i, radius * Math.max(0.06, Math.min(1, v)));
      return `${p.x},${p.y}`;
    })
    .join(" ");

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <Polygon key={f} points={ringPoints(f)} fill="none" stroke={colors.cardBorder} strokeWidth={1} />
        ))}
        {labels.map((_, i) => {
          const p = pt(i, radius);
          return <Line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={colors.cardBorder} strokeWidth={1} />;
        })}
        {labels.map((label, i) => {
          const p = pt(i, radius + 17);
          return (
            <SvgText
              key={`${label}-${i}`}
              x={p.x}
              y={p.y + 3}
              fontSize={9}
              fontWeight="700"
              fill={colors.textSecondary}
              textAnchor="middle"
            >
              {label}
            </SvgText>
          );
        })}
      </Svg>
      {/* Value polygon on its own layer so it can scale out from the center */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: anim,
            transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }],
          },
        ]}
      >
        <Svg width={size} height={size}>
          <Polygon
            points={valuePoints}
            fill={strokeColor + "2E"}
            stroke={strokeColor}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {values.map((v, i) => {
            const p = pt(i, radius * Math.max(0.06, Math.min(1, v)));
            return <Circle key={i} cx={p.x} cy={p.y} r={3} fill={strokeColor} />;
          })}
        </Svg>
      </Animated.View>
    </View>
  );
}

// ── MeterBar ──────────────────────────────────────────────────────────────────

type MeterBarProps = {
  /** 0..1 fill. */
  value01: number;
  color: string;
  height?: number;
  delay?: number;
  style?: StyleProp<ViewStyle>;
};

/** Horizontal bar that fills to `value01` on mount. */
export function MeterBar({ value01, color, height = 5, delay = 200, style }: MeterBarProps) {
  const { colors } = useTheme();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: Math.max(0, Math.min(1, value01)),
      duration: 900,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [anim, value01, delay]);

  const width = anim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  return (
    <View
      style={[
        { height, borderRadius: height / 2, backgroundColor: colors.cardBorder, overflow: "hidden" },
        style,
      ]}
    >
      <Animated.View style={{ height: "100%", borderRadius: height / 2, width, backgroundColor: color }} />
    </View>
  );
}

// ── PulsingDot ────────────────────────────────────────────────────────────────

type PulsingDotProps = {
  color: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
};

/** Marker dot with a soft expanding pulse ring — for photo annotations. */
export function PulsingDot({ color, size = 10, style }: PulsingDotProps) {
  const { colors } = useTheme();
  const p = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(p, {
          toValue: 1,
          duration: 1300,
          easing: Easing.out(Easing.quad),
          useNativeDriver: ND,
        }),
        Animated.delay(250),
        Animated.timing(p, { toValue: 0, duration: 0, useNativeDriver: ND }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [p]);

  const ringScale = p.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] });
  const ringOpacity = p.interpolate({ inputRange: [0, 1], outputRange: [0.65, 0] });

  return (
    <View style={[{ width: size, height: size, alignItems: "center", justifyContent: "center" }, style]}>
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity: ringOpacity,
          transform: [{ scale: ringScale }],
        }}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          borderWidth: 1.5,
          borderColor: "rgba(0,0,0,0.45)",
        }}
      />
    </View>
  );
}
