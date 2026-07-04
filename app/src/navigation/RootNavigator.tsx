import { ActivityIndicator, StyleSheet, View } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { AuthScreen } from "../features/auth/AuthScreen";
import { useAuth } from "../features/auth/AuthContext";
import { OnboardingScreen } from "../features/onboarding/OnboardingScreen";
import { TodayScreen } from "../features/today/TodayScreen";
import { TextMealLogger } from "../features/meals/TextMealLogger";
import { VoiceMealLogger } from "../features/meals/VoiceMealLogger";
import { TextWorkoutLogger } from "../features/workouts/TextWorkoutLogger";
import { VoiceWorkoutLogger } from "../features/workouts/VoiceWorkoutLogger";
import { DemoCoachScreen } from "../features/demo/DemoCoachScreen";
import { colors } from "../theme/colors";
import type { RootStackParamList } from "./types";

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { initializing } = useAuth();

  if (initializing) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <Stack.Navigator
      initialRouteName="DemoCoach"
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background }
      }}
    >
      <Stack.Screen name="DemoCoach" component={DemoCoachScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Auth" component={AuthScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Today" component={TodayScreen} options={{ headerShown: false }} />
      <Stack.Screen name="TextMeal" component={TextMealLogger} options={{ title: "Log Meal" }} />
      <Stack.Screen name="VoiceMeal" component={VoiceMealLogger} options={{ title: "Voice Meal" }} />
      <Stack.Screen name="TextWorkout" component={TextWorkoutLogger} options={{ title: "Log Workout" }} />
      <Stack.Screen name="VoiceWorkout" component={VoiceWorkoutLogger} options={{ title: "Log Workout" }} />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background
  }
});
