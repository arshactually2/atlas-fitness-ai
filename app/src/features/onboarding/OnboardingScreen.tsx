import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { TextField } from "../../components/TextField";
import { useAuth } from "../auth/AuthContext";
import { supabase } from "../../lib/supabase";
import { calculateTargets } from "../../lib/targets";
import { colors } from "../../theme/colors";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "Onboarding">;

const goals = [
  { id: "cut", label: "Cut" },
  { id: "maintain", label: "Maintain" },
  { id: "bulk", label: "Bulk" }
];

const activityLevels = [
  { id: "sedentary", label: "Sedentary" },
  { id: "lightly_active", label: "Lightly active" },
  { id: "moderately_active", label: "Moderately active" },
  { id: "very_active", label: "Very active" }
];

export function OnboardingScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [checking, setChecking] = useState(true);
  const [goal, setGoal] = useState("cut");
  const [heightCm, setHeightCm] = useState("180");
  const [weightKg, setWeightKg] = useState("80");
  const [birthYear, setBirthYear] = useState("2000");
  const [activityLevel, setActivityLevel] = useState("lightly_active");
  const [trainingExperience, setTrainingExperience] = useState("intermediate");
  const [dietPreferences, setDietPreferences] = useState("");
  const [preferredFoods, setPreferredFoods] = useState("");
  const [supplements, setSupplements] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("onboarding_profiles")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        setChecking(false);
        if (data) navigation.replace("Today");
      });
  }, [navigation, user]);

  const save = async () => {
    if (!user) return;
    const parsedHeight = Number(heightCm);
    const parsedWeight = Number(weightKg);
    const parsedBirthYear = Number(birthYear);

    if (!parsedHeight || !parsedWeight || !parsedBirthYear) {
      Alert.alert("Missing details", "Height, weight, and birth year are required.");
      return;
    }

    const targets = calculateTargets({
      goal,
      heightCm: parsedHeight,
      weightKg: parsedWeight,
      birthYear: parsedBirthYear,
      activityLevel
    });

    setSaving(true);
    const { error } = await supabase.from("onboarding_profiles").upsert({
      user_id: user.id,
      goal,
      height_cm: parsedHeight,
      weight_kg: parsedWeight,
      birth_year: parsedBirthYear,
      activity_level: activityLevel,
      training_experience: trainingExperience,
      diet_preferences: dietPreferences || null,
      preferred_foods: preferredFoods || null,
      supplements: supplements || null,
      calorie_target: targets.calories,
      protein_target: targets.protein,
      carbs_target: targets.carbs,
      fat_target: targets.fat
    });
    setSaving(false);

    if (error) {
      Alert.alert("Could not save onboarding", error.message);
      return;
    }

    navigation.replace("Today");
  };

  if (checking) {
    return (
      <Screen>
        <Text style={styles.title}>Loading your coach...</Text>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Text style={styles.title}>Let’s set your baseline.</Text>
      <Text style={styles.body}>A few details let Atlas calculate today’s starting targets.</Text>

      <Card>
        <Text style={styles.label}>Goal</Text>
        <View style={styles.options}>
          {goals.map((item) => (
            <Pill key={item.id} label={item.label} selected={goal === item.id} onPress={() => setGoal(item.id)} />
          ))}
        </View>
      </Card>

      <Card>
        <TextField keyboardType="numeric" onChangeText={setHeightCm} placeholder="Height cm" value={heightCm} />
        <TextField keyboardType="numeric" onChangeText={setWeightKg} placeholder="Weight kg" value={weightKg} />
        <TextField keyboardType="numeric" onChangeText={setBirthYear} placeholder="Birth year" value={birthYear} />
      </Card>

      <Card>
        <Text style={styles.label}>Activity level</Text>
        <View style={styles.options}>
          {activityLevels.map((item) => (
            <Pill
              key={item.id}
              label={item.label}
              selected={activityLevel === item.id}
              onPress={() => setActivityLevel(item.id)}
            />
          ))}
        </View>
      </Card>

      <Card>
        <TextField onChangeText={setTrainingExperience} placeholder="Training experience" value={trainingExperience} />
        <TextField onChangeText={setDietPreferences} placeholder="Diet preferences" value={dietPreferences} />
        <TextField onChangeText={setPreferredFoods} placeholder="Preferred foods" value={preferredFoods} />
        <TextField onChangeText={setSupplements} placeholder="Supplements" value={supplements} />
      </Card>

      <Button label="Create My Targets" loading={saving} onPress={save} />
    </Screen>
  );
}

function Pill({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.pill, selected && styles.pillSelected]}>
      <Text style={[styles.pillText, selected && styles.pillTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: {
    color: colors.text,
    fontSize: 36,
    fontWeight: "900",
    lineHeight: 40
  },
  body: {
    color: colors.textMuted,
    fontSize: 17,
    lineHeight: 24
  },
  label: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800"
  },
  options: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  pill: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  pillSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent
  },
  pillText: {
    color: colors.textMuted,
    fontWeight: "700"
  },
  pillTextSelected: {
    color: colors.text
  }
});
