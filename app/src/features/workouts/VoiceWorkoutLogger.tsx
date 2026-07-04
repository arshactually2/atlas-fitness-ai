import { useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { colors } from "../../theme/colors";
import { useAuth } from "../auth/AuthContext";
import { useVoiceRecorder } from "../voice/useVoiceRecorder";
import { parseWorkout, saveWorkoutLog } from "./workoutService";
import type { ParsedWorkout } from "../../types/domain";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "VoiceWorkout">;

export function VoiceWorkoutLogger({ navigation }: Props) {
  const { user } = useAuth();
  const recorder = useVoiceRecorder();
  const [transcript, setTranscript] = useState("");
  const [parsed, setParsed] = useState<ParsedWorkout | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleRecording = async () => {
    try {
      if (recorder.recording) {
        const text = await recorder.stopAndTranscribe();
        setTranscript(text);
        if (text) setParsed(await parseWorkout(text));
      } else {
        setTranscript("");
        setParsed(null);
        await recorder.start();
      }
    } catch (error) {
      Alert.alert("Voice logging failed", error instanceof Error ? error.message : "Try again.");
    }
  };

  const save = async () => {
    if (!user || !parsed || !transcript) return;
    setSaving(true);
    try {
      await saveWorkoutLog(user.id, transcript, parsed, "voice");
      navigation.replace("Today");
    } catch (error) {
      Alert.alert("Could not save workout", error instanceof Error ? error.message : "Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>Speak your workout.</Text>
      <Text style={styles.body}>Say sets naturally, then confirm before Atlas saves them.</Text>
      <Button
        label={recorder.recording ? "Stop Recording" : "Start Recording"}
        loading={recorder.transcribing}
        onPress={toggleRecording}
      />
      {transcript ? (
        <Card>
          <Text style={styles.cardTitle}>Transcript</Text>
          <Text style={styles.body}>{transcript}</Text>
        </Card>
      ) : null}
      {parsed ? (
        <Card>
          <Text style={styles.cardTitle}>Confirm workout</Text>
          {parsed.exercises.map((exercise) => (
            <Text key={exercise.name} style={styles.exercise}>
              {exercise.name} · {exercise.sets.length} set{exercise.sets.length === 1 ? "" : "s"}
            </Text>
          ))}
          <Button label="Save Workout" loading={saving} onPress={save} />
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
