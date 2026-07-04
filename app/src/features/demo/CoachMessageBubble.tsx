import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/colors";

export function CoachMessageBubble({ content, role }: { content: string; role: "user" | "assistant" }) {
  return (
    <View style={[styles.bubble, role === "user" ? styles.userBubble : styles.assistantBubble]}>
      <Text style={styles.text}>{content}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: "88%",
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: "#88baff",
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 }
  },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: "#d8e8ff"
  },
  assistantBubble: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.9)"
  },
  text: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 22
  }
});
