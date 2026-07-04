import { useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { TextField } from "../../components/TextField";
import { colors } from "../../theme/colors";
import { useAuth } from "../auth/AuthContext";
import { parseWorkout, saveWorkoutLog } from "./workoutService";
import type { ParsedWorkout } from "../../types/domain";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "TextWorkout">;

export function TextWorkoutLogger({ navigation }: Props) {
  const { user } = useAuth();
  const [input, setInput] = useState("");
  const [parsed, setParsed] = useState<ParsedWorkout | null>(null);
  const [loading, setLoading] = useState(false);

  const parse = async () => {
    if (!input.trim()) return;
    setLoading(true);
    try {
      setParsed(await parseWorkout(input.trim()));
    } catch (error) {
      Alert.alert("Could not parse workout", error instanceof Error ? error.message : "Try again.");
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    if (!user || !parsed) return;
    setLoading(true);
    try {
      await saveWorkoutLog(user.id, input.trim(), parsed, "text");
      navigation.replace("Today");
    } catch (error) {
      Alert.alert("Could not save workout", error instanceof Error ? error.message : "Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <Text style={styles.title}>Log your workout.</Text>
      <Text style={styles.body}>Write naturally, like “Bench 80 for 8, 80 for 7.”</Text>
      <TextField
        multiline
        onChangeText={(value) => {
          setInput(value);
          setParsed(null);
        }}
        placeholder="Describe your workout"
        style={styles.textArea}
        value={input}
      />
      <Button label="Parse Workout" loading={loading && !parsed} onPress={parse} disabled={!input.trim()} />

      {parsed ? (
        <Card>
          <Text style={styles.cardTitle}>Confirm workout</Text>
          {parsed.exercises.map((exercise) => (
            <Text key={exercise.name} style={styles.exercise}>
              {exercise.name} · {exercise.sets.length} set{exercise.sets.length === 1 ? "" : "s"}
            </Text>
          ))}
          <Button label="Save Workout" loading={loading} onPress={save} />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    color: colors.text,
    fontSize: 34,
    fontWeight: "900"
  },
  body: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23
  },
  textArea: {
    minHeight: 140,
    paddingTop: 14,
    textAlignVertical: "top"
  },
  cardTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "900"
  },
  exercise: {
    color: colors.text,
    fontSize: 16
  }
});
