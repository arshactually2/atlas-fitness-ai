import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

export type AtlasOrbState = "idle" | "listening" | "thinking" | "speaking" | "confirming";

type AtlasOrbProps = {
  state: AtlasOrbState;
  meterLevel: number;
  size?: number;
};

export function AtlasOrb({ meterLevel, size = 188, state }: AtlasOrbProps) {
  const breath = useRef(new Animated.Value(0)).current;
  const rotate = useRef(new Animated.Value(0)).current;
  const active = state !== "idle";
  const level = state === "listening" ? Math.max(0.12, meterLevel) : state === "speaking" ? 0.78 : state === "thinking" ? 0.42 : 0.18;

  useEffect(() => {
    breath.stopAnimation();
    rotate.stopAnimation();

    Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: state === "listening" ? 260 : state === "speaking" ? 360 : 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: state === "listening" ? 260 : state === "speaking" ? 360 : 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        })
      ])
    ).start();

    Animated.loop(
      Animated.timing(rotate, {
        toValue: 1,
        duration: state === "thinking" ? 3600 : 6200,
        easing: Easing.linear,
        useNativeDriver: true
      })
    ).start();
  }, [breath, rotate, state]);

  const glowScale = breath.interpolate({
    inputRange: [0, 1],
    outputRange: active ? [1 + level * 0.02, 1.1 + level * 0.16] : [0.98, 1.04]
  });
  const orbScale = breath.interpolate({
    inputRange: [0, 1],
    outputRange: active ? [0.98, 1.03 + level * 0.08] : [1, 1.015]
  });
  const glowOpacity = breath.interpolate({
    inputRange: [0, 1],
    outputRange: active ? [0.34, 0.7] : [0.16, 0.28]
  });
  const spin = rotate.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"]
  });
  const diameter = size;
  const core = size * 0.72;

  return (
    <View style={[styles.wrap, { width: diameter, height: diameter }]}>
      <Animated.View
        style={[
          styles.glow,
          state === "listening" && styles.listenGlow,
          state === "speaking" && styles.speakGlow,
          {
            width: diameter,
            height: diameter,
            borderRadius: diameter / 2,
            opacity: glowOpacity,
            transform: [{ scale: glowScale }]
          }
        ]}
      />
      <Animated.View
        style={[
          styles.outerRing,
          {
            width: core + 30 + level * 20,
            height: core + 30 + level * 20,
            borderRadius: (core + 30 + level * 20) / 2,
            opacity: state === "idle" ? 0.2 : 0.42,
            transform: [{ scale: glowScale }]
          }
        ]}
      />
      <Animated.View
        style={[
          styles.orb,
          {
            width: core,
            height: core,
            borderRadius: core / 2,
            transform: [{ scale: orbScale }]
          }
        ]}
      >
        <Animated.View style={[styles.liquid, { transform: [{ rotate: spin }] }]} />
        <Animated.View style={[styles.liquidTwo, { transform: [{ rotate: spin }, { scale: 0.82 + level * 0.18 }] }]} />
        <View style={styles.shine} />
        {state === "speaking" || state === "listening" ? (
          <View style={styles.bars}>
            {[0.35, 0.58, 0.94, 0.68, 0.46].map((bar, index) => (
              <Animated.View
                key={index}
                style={[
                  styles.bar,
                  {
                    height: 12 + 42 * Math.min(1, bar * level),
                    opacity: state === "listening" ? 0.26 + level * 0.48 : 0.7
                  }
                ]}
              />
            ))}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center"
  },
  glow: {
    position: "absolute",
    backgroundColor: "rgba(22, 145, 255, 0.32)",
    shadowColor: "#70caff",
    shadowOpacity: 0.65,
    shadowRadius: 34,
    shadowOffset: { width: 0, height: 0 }
  },
  listenGlow: {
    backgroundColor: "rgba(40, 196, 255, 0.34)"
  },
  speakGlow: {
    backgroundColor: "rgba(25, 122, 255, 0.38)"
  },
  outerRing: {
    position: "absolute",
    borderWidth: 16,
    borderColor: "rgba(231, 245, 255, 0.95)"
  },
  orb: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0a84ff",
    overflow: "hidden"
  },
  liquid: {
    position: "absolute",
    width: "118%",
    height: "68%",
    top: "4%",
    left: "-8%",
    borderRadius: 80,
    backgroundColor: "rgba(128, 213, 255, 0.64)"
  },
  liquidTwo: {
    position: "absolute",
    width: "122%",
    height: "58%",
    bottom: "-16%",
    right: "-20%",
    borderRadius: 80,
    backgroundColor: "rgba(0, 101, 255, 0.58)"
  },
  shine: {
    position: "absolute",
    top: "18%",
    left: "22%",
    width: "70%",
    height: "22%",
    borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.26)",
    transform: [{ rotate: "-18deg" }]
  },
  bars: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7
  },
  bar: {
    width: 7,
    borderRadius: 6,
    backgroundColor: "rgba(255,255,255,0.74)"
  }
});
