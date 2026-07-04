import { useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { colors } from "../../theme/colors";
import { useAuth } from "../auth/AuthContext";
import { useVoiceRecorder } from "../voice/useVoiceRecorder";
import { parseMeal, saveMealLog } from "./mealService";
import type { ParsedMeal } from "../../types/domain";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "VoiceMeal">;

export function VoiceMealLogger({ navigation }: Props) {
  const { user } = useAuth();
  const recorder = useVoiceRecorder();
  const [transcript, setTranscript] = useState("");
  const [parsed, setParsed] = useState<ParsedMeal | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleRecording = async () => {
    try {
      if (recorder.recording) {
        const text = await recorder.stopAndTranscribe();
        setTranscript(text);
        if (user && text) setParsed(await parseMeal(user.id, text));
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
      await saveMealLog(user.id, transcript, parsed, "voice");
      navigation.replace("Today");
    } catch (error) {
      Alert.alert("Could not save meal", error instanceof Error ? error.message : "Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>Speak your meal.</Text>
      <Text style={styles.body}>Atlas needs microphone access only when you use voice logging.</Text>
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
          <Text style={styles.cardTitle}>{Math.round(parsed.calories)} kcal</Text>
          <Text style={styles.body}>
            Protein {Math.round(parsed.protein)}g · Carbs {Math.round(parsed.carbs)}g · Fat{" "}
            {Math.round(parsed.fat)}g
          </Text>
          <Button label="Save Meal" loading={saving} onPress={save} />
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
  }
});
