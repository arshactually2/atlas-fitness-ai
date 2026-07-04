import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { colors } from "../../theme/colors";
import { useAuth } from "../auth/AuthContext";
import { fetchToday, generateDailySummary } from "./todayService";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "Today">;
type TodayData = Awaited<ReturnType<typeof fetchToday>>;

export function TodayScreen({ navigation }: Props) {
  const { user, signOut } = useAuth();
  const [data, setData] = useState<TodayData | null>(null);
  const [loading, setLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      setData(await fetchToday(user.id));
    } catch (error) {
      Alert.alert("Could not load today", error instanceof Error ? error.message : "Try again.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const createSummary = async () => {
    setSummaryLoading(true);
    try {
      await generateDailySummary();
      await load();
    } catch (error) {
      Alert.alert("Could not generate feedback", error instanceof Error ? error.message : "Try again.");
    } finally {
      setSummaryLoading(false);
    }
  };

  const profile = data?.profile;
  const totals = data?.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };

  return (
    <Screen
      scroll
      style={styles.screen}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Today</Text>
          <Text style={styles.body}>{data?.date ?? ""}</Text>
        </View>
        <Button label="Sign Out" onPress={signOut} variant="ghost" />
      </View>

      <Card>
        <Text style={styles.cardLabel}>Calories</Text>
        <Text style={styles.calories}>
          {Math.round(totals.calories)}
          <Text style={styles.target}> / {profile?.calorie_target ?? 0}</Text>
        </Text>
        <View style={styles.macroGrid}>
          <Macro label="Protein" value={totals.protein} target={profile?.protein_target ?? 0} color={colors.protein} />
          <Macro label="Carbs" value={totals.carbs} target={profile?.carbs_target ?? 0} color={colors.carbs} />
          <Macro label="Fat" value={totals.fat} target={profile?.fat_target ?? 0} color={colors.fat} />
        </View>
      </Card>

      <Card>
        <Text style={styles.cardLabel}>Quick log</Text>
        <View style={styles.actions}>
          <Button label="Text Meal" onPress={() => navigation.navigate("TextMeal")} />
          <Button label="Voice Meal" onPress={() => navigation.navigate("VoiceMeal")} variant="secondary" />
          <Button label="Text Workout" onPress={() => navigation.navigate("TextWorkout")} variant="secondary" />
          <Button label="Voice Workout" onPress={() => navigation.navigate("VoiceWorkout")} variant="secondary" />
        </View>
      </Card>

      <Card>
        <Text style={styles.cardLabel}>Daily feedback</Text>
        <Text style={styles.body}>
          {data?.summary?.ai_feedback ?? "Generate a short coaching note once you have something logged today."}
        </Text>
        <Button label="Generate Feedback" loading={summaryLoading} onPress={createSummary} />
      </Card>

      <Card>
        <Text style={styles.cardLabel}>Meals</Text>
        {data?.meals.length ? (
          data.meals.map((meal) => (
            <Text key={meal.id} style={styles.logLine}>
              {Math.round(Number(meal.calories))} kcal · {meal.raw_input}
            </Text>
          ))
        ) : (
          <Text style={styles.body}>No meals logged yet.</Text>
        )}
      </Card>

      <Card>
        <Text style={styles.cardLabel}>Workouts</Text>
        {data?.workouts.length ? (
          data.workouts.map((workout) => (
            <Text key={workout.id} style={styles.logLine}>
              {workout.raw_input}
            </Text>
          ))
        ) : (
          <Text style={styles.body}>No workouts logged yet.</Text>
        )}
      </Card>
    </Screen>
  );
}

function Macro({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  return (
    <View style={styles.macro}>
      <Text style={[styles.macroValue, { color }]}>{Math.round(value)}g</Text>
      <Text style={styles.body}>
        {label} / {target}g
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    paddingBottom: 44
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  title: {
    color: colors.text,
    fontSize: 40,
    fontWeight: "900"
  },
  body: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22
  },
  cardLabel: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  },
  calories: {
    color: colors.text,
    fontSize: 48,
    fontWeight: "900"
  },
  target: {
    color: colors.textSubtle,
    fontSize: 24
  },
  macroGrid: {
    flexDirection: "row",
    gap: 10
  },
  macro: {
    flex: 1,
    gap: 4
  },
  macroValue: {
    fontSize: 20,
    fontWeight: "900"
  },
  actions: {
    gap: 10
  },
  logLine: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 22
  }
});
