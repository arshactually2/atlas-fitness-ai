import { useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { TextField } from "../../components/TextField";
import { colors } from "../../theme/colors";
import { useAuth } from "../auth/AuthContext";
import { parseMeal, saveMealLog } from "./mealService";
import type { ParsedMeal } from "../../types/domain";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "TextMeal">;

export function TextMealLogger({ navigation }: Props) {
  const { user } = useAuth();
  const [input, setInput] = useState("");
  const [parsed, setParsed] = useState<ParsedMeal | null>(null);
  const [loading, setLoading] = useState(false);

  const parse = async () => {
    if (!user || !input.trim()) return;
    setLoading(true);
    try {
      setParsed(await parseMeal(user.id, input.trim()));
    } catch (error) {
      Alert.alert("Could not parse meal", error instanceof Error ? error.message : "Try again.");
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    if (!user || !parsed) return;
    setLoading(true);
    try {
      await saveMealLog(user.id, input.trim(), parsed, "text");
      navigation.replace("Today");
    } catch (error) {
      Alert.alert("Could not save meal", error instanceof Error ? error.message : "Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <Text style={styles.title}>What did you eat?</Text>
      <Text style={styles.body}>Write naturally, like “250g Skyr and 80g oats.”</Text>
      <TextField
        multiline
        onChangeText={(value) => {
          setInput(value);
          setParsed(null);
        }}
        placeholder="Describe your meal"
        style={styles.textArea}
        value={input}
      />
      <Button label="Parse Meal" loading={loading && !parsed} onPress={parse} disabled={!input.trim()} />

      {parsed ? (
        <Card>
          <Text style={styles.cardTitle}>Confirm meal</Text>
          <Text style={styles.total}>{Math.round(parsed.calories)} kcal</Text>
          <Text style={styles.body}>
            Protein {Math.round(parsed.protein)}g · Carbs {Math.round(parsed.carbs)}g · Fat{" "}
            {Math.round(parsed.fat)}g
          </Text>
          {parsed.foods.map((food) => (
            <Text key={`${food.name}-${food.quantity}`} style={styles.food}>
              {food.name} {food.quantity ? `· ${food.quantity}` : ""}
            </Text>
          ))}
          <Button label="Save Meal" loading={loading} onPress={save} />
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
  total: {
    color: colors.accent,
    fontSize: 36,
    fontWeight: "900"
  },
  food: {
    color: colors.text,
    fontSize: 15
  }
});
