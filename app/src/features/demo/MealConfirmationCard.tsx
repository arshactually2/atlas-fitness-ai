import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/colors";
import type { AtlasParsedResult } from "./atlasPrototypeTypes";

type MealConfirmationCardProps = {
  result: AtlasParsedResult;
  onCancel: () => void;
  onRetry: () => void;
  onSave: () => void;
};

export function MealConfirmationCard({ onCancel, onRetry, onSave, result }: MealConfirmationCardProps) {
  if (!result.meal) return null;
  const meal = result.meal;
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.title}>{result.clarificationNeeded ? "Meal needs detail" : "Review meal"}</Text>
        <Text style={styles.chip}>{result.clarificationNeeded ? "Needs detail" : "Ready to save"}</Text>
      </View>
      <Text style={styles.transcript} numberOfLines={3}>
        {result.rawInput}
      </Text>
      {result.usedMemory.length ? <Text style={styles.memory}>Used memory: {formatUsedMemory(result)}</Text> : null}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.metric}>{Math.round(meal.calories)} cal meal</Text>
        <Text style={styles.body}>{Math.round(meal.protein)}g protein · {Math.round(meal.carbs)}g carbs · {Math.round(meal.fat)}g fat</Text>
        {meal.foods.map((food) => (
          <View key={`${food.name}-${food.quantity}`} style={styles.foodRow}>
            <Text style={styles.foodName}>{food.name}</Text>
            <Text style={styles.body}>{food.quantity ?? "serving"} · {Math.round(food.calories)} cal</Text>
          </View>
        ))}
      </ScrollView>
      {!result.clarificationNeeded ? (
        <View style={styles.actions}>
          <Pressable style={styles.secondaryAction} onPress={onRetry}>
            <Text style={styles.secondaryText}>Edit</Text>
          </Pressable>
          <Pressable style={styles.secondaryAction} onPress={onCancel}>
            <Text style={styles.secondaryText}>Retry</Text>
          </Pressable>
          <Pressable style={styles.primaryAction} onPress={onSave}>
            <Text style={styles.primaryText}>Save</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function formatUsedMemory(result: AtlasParsedResult) {
  if (!result.usedMemoryDetails?.length) return result.usedMemory.join(", ");
  return result.usedMemoryDetails
    .map((memory) => {
      const source = memory.source === "nutrition_label" ? "label" : "memory";
      const serving = memory.serving ? ` · ${memory.serving}` : "";
      return `${memory.name} ${source}${serving} · ${Math.round(memory.calories)} cal`;
    })
    .join(", ");
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderWidth: 1,
    borderColor: "#e3e8f2",
    padding: 16,
    gap: 10
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  title: {
    color: colors.text,
    flex: 1,
    fontSize: 22,
    fontWeight: "900"
  },
  chip: {
    color: colors.textMuted,
    backgroundColor: "#f2f2f2",
    borderRadius: 14,
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: "900"
  },
  transcript: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 21
  },
  memory: {
    color: "#0065c8",
    fontSize: 13,
    fontWeight: "900"
  },
  scroll: {
    maxHeight: 178
  },
  scrollContent: {
    gap: 8,
    paddingBottom: 4
  },
  metric: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: 0
  },
  body: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 21
  },
  foodRow: {
    gap: 2
  },
  foodName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900"
  },
  actions: {
    flexDirection: "row",
    gap: 8
  },
  primaryAction: {
    flex: 1,
    minHeight: 50,
    borderRadius: 20,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center"
  },
  primaryText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900"
  },
  secondaryAction: {
    flex: 1,
    minHeight: 50,
    borderRadius: 20,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  secondaryText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900"
  }
});
