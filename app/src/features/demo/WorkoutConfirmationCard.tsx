import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/colors";
import type { ParsedWorkout } from "../../types/domain";
import { previousExercisePerformance, workoutVolumeKg } from "./atlasPrototypeStore";
import type { AtlasParsedResult, AtlasPrototypeState } from "./atlasPrototypeTypes";

type WorkoutConfirmationCardProps = {
  result: AtlasParsedResult;
  prototypeState: AtlasPrototypeState;
  onCancel: () => void;
  onRetry: () => void;
  onSave: () => void;
};

export function WorkoutConfirmationCard({ onCancel, onRetry, onSave, prototypeState, result }: WorkoutConfirmationCardProps) {
  if (!result.workout) return null;
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.title}>{result.clarificationNeeded ? "Workout needs detail" : "Review workout"}</Text>
        <Text style={styles.chip}>{result.clarificationNeeded ? "Needs detail" : "Ready to save"}</Text>
      </View>
      <Text style={styles.transcript} numberOfLines={3}>
        {result.rawInput}
      </Text>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {result.workout.exercises.map((exercise) => {
          const sets = safeWorkoutSets(exercise);
          return (
            <View key={exercise.name} style={styles.exerciseBlock}>
              <View style={styles.exerciseTop}>
                <View style={styles.exerciseTitleBlock}>
                  <Text style={styles.exerciseName}>{titleCase(exercise.normalizedName ?? exercise.name)}</Text>
                  <Text style={styles.meta}>
                    {exercise.target ? `${exercise.target}` : "Manual exercise"}
                    {exercise.equipment ? ` · ${exercise.equipment}` : ""}
                  </Text>
                </View>
                <Text style={styles.matchChip}>{matchLabel(exercise.matchSource)}</Text>
              </View>
              <Text style={styles.previousText}>
                Previous: {formatSet(previousExercisePerformance(prototypeState, exercise)?.topSet)}
              </Text>
              {sets.length ? (
                <View style={styles.table}>
                  <View style={styles.tableRow}>
                    <Text style={styles.tableHead}>Set</Text>
                    <Text style={styles.tableHead}>kg</Text>
                    <Text style={styles.tableHead}>Reps</Text>
                    <Text style={styles.tableHead}>Volume</Text>
                  </View>
                  {sets.map((set, index) => (
                    <View key={`${exercise.name}-${index}`} style={styles.tableRow}>
                      <Text style={styles.tableCell}>{index + 1}</Text>
                      <Text style={styles.tableCell}>{formatWeight(set.weightKg)}</Text>
                      <Text style={styles.tableCell}>{set.reps ? Math.round(set.reps) : "-"}</Text>
                      <Text style={styles.tableCell}>{formatVolume(set.weightKg, set.reps)}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.body}>Sets/reps missing</Text>
              )}
              {exercise.notes ? <Text style={styles.body}>{exercise.notes}</Text> : null}
            </View>
          );
        })}
        {result.workout.notes ? <Text style={styles.body}>{result.workout.notes}</Text> : null}
        <Text style={styles.volumeSummary}>{Math.round(workoutVolumeKg(result.workout)).toLocaleString()} kg total volume</Text>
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

function matchLabel(source: ParsedWorkout["exercises"][number]["matchSource"]) {
  if (source === "exercisedb") return "Matched";
  if (source === "memory") return "Memory";
  return "Manual";
}

function safeWorkoutSets(exercise: ParsedWorkout["exercises"][number]) {
  return Array.isArray(exercise.sets) ? exercise.sets : [];
}

function formatSet(set?: { reps?: number; weightKg?: number; durationMinutes?: number }) {
  if (!set) return "No previous";
  if (set.durationMinutes && !set.reps && !set.weightKg) return `${Math.round(set.durationMinutes)} min`;
  const weight = set.weightKg ? `${formatWeight(set.weightKg)} x ` : "";
  const reps = set.reps ? `${Math.round(set.reps)}` : "-";
  return `${weight}${reps}`;
}

function formatWeight(value?: number) {
  return value ? `${Number.isInteger(value) ? value : value.toFixed(1)}` : "-";
}

function formatVolume(weight?: number, reps?: number) {
  return weight && reps ? `${Math.round(weight * reps)}` : "-";
}

function titleCase(value: string) {
  return value
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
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
  scroll: {
    maxHeight: 210
  },
  scrollContent: {
    gap: 10,
    paddingBottom: 4
  },
  exerciseBlock: {
    gap: 8
  },
  exerciseTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10
  },
  exerciseTitleBlock: {
    flex: 1
  },
  exerciseName: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  },
  meta: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2
  },
  matchChip: {
    color: colors.textMuted,
    backgroundColor: "#f2f2f2",
    borderRadius: 13,
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 5,
    fontSize: 11,
    fontWeight: "900"
  },
  previousText: {
    color: "#0065c8",
    fontSize: 13,
    fontWeight: "900"
  },
  table: {
    borderRadius: 16,
    backgroundColor: "#f8f8f8",
    padding: 10,
    gap: 6
  },
  tableRow: {
    flexDirection: "row",
    gap: 8
  },
  tableHead: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "900"
  },
  tableCell: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: "900"
  },
  volumeSummary: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900"
  },
  body: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 21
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
