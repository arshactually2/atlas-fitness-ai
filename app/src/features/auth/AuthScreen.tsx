import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Screen } from "../../components/Screen";
import { TextField } from "../../components/TextField";
import { Card } from "../../components/Card";
import { hasSupabaseConfig } from "../../lib/env";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";

export function AuthScreen() {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-up");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!email.trim() || password.length < 6) {
      Alert.alert("Check your details", "Use an email and a password with at least 6 characters.");
      return;
    }

    setLoading(true);
    const result =
      mode === "sign-up"
        ? await supabase.auth.signUp({ email: email.trim(), password })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);

    if (result.error) {
      Alert.alert("Could not continue", result.error.message);
    }
  };

  return (
    <Screen style={styles.screen}>
      <View style={styles.hero}>
        <Text style={styles.kicker}>Project Atlas</Text>
        <Text style={styles.title}>Your AI fitness coach.</Text>
        <Text style={styles.body}>
          Log meals and workouts naturally. Atlas remembers the details and keeps today clear.
        </Text>
      </View>

      <View style={styles.form}>
        {!hasSupabaseConfig ? (
          <Card>
            <Text style={styles.configTitle}>Demo shell mode</Text>
            <Text style={styles.body}>
              Add Supabase values to .env to enable sign-up, onboarding, and logging.
            </Text>
          </Card>
        ) : null}
        <TextField
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          onChangeText={setEmail}
          placeholder="Email"
          value={email}
        />
        <TextField
          autoCapitalize="none"
          onChangeText={setPassword}
          placeholder="Password"
          secureTextEntry
          value={password}
        />
        <Button
          label={mode === "sign-up" ? "Create Account" : "Sign In"}
          loading={loading}
          onPress={submit}
        />
        <Button
          label={mode === "sign-up" ? "I already have an account" : "Create a new account"}
          onPress={() => setMode(mode === "sign-up" ? "sign-in" : "sign-up")}
          variant="ghost"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    justifyContent: "space-between"
  },
  hero: {
    gap: 14,
    paddingTop: 56
  },
  kicker: {
    color: colors.accent,
    fontSize: 18,
    fontWeight: "800"
  },
  title: {
    color: colors.text,
    fontSize: 46,
    fontWeight: "900",
    lineHeight: 50
  },
  body: {
    color: colors.textMuted,
    fontSize: 18,
    lineHeight: 26
  },
  configTitle: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: "900"
  },
  form: {
    gap: 12
  }
});
