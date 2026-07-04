import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { BlurView } from "expo-blur";
import { Mic, Plus, Send, Square, X } from "lucide-react-native";
import { colors } from "../../theme/colors";
import { AtlasOrb, type AtlasOrbState } from "./AtlasOrb";
import type { AtlasParsedResult, AtlasPrototypeState } from "./atlasPrototypeTypes";
import { CoachMessageBubble } from "./CoachMessageBubble";
import { MealConfirmationCard } from "./MealConfirmationCard";
import { WorkoutConfirmationCard } from "./WorkoutConfirmationCard";
import { FoodImageConfirmationCard } from "./FoodImageConfirmationCard";
import type { FoodImageAnalysis } from "./atlasPrototypeTypes";

type AtlasConversationOverlayProps = {
  assistantReply?: string;
  busy: boolean;
  composerValue: string;
  meterLevel: number;
  mode: AtlasOrbState;
  pendingImageAnalysis: FoodImageAnalysis | null;
  pendingResult: AtlasParsedResult | null;
  prototypeState: AtlasPrototypeState;
  recording: boolean;
  userInput: string;
  visible: boolean;
  onCancelPending: () => void;
  onChangeComposer: (value: string) => void;
  onClose: () => void;
  onOpenSheet: () => void;
  onRetryPending: () => void;
  onApplyImageEdit: (analysis: FoodImageAnalysis) => void;
  onLogImageMeal: () => void;
  onRetryImageAnalysis: () => void;
  onSaveImageMemory: () => void;
  onSavePending: () => void;
  onStartVoice: () => void;
  onStopVoice: () => void;
  onSubmitComposer: () => void;
};

export function AtlasConversationOverlay({
  assistantReply,
  busy,
  composerValue,
  meterLevel,
  mode,
  onCancelPending,
  onChangeComposer,
  onApplyImageEdit,
  onClose,
  onLogImageMeal,
  onOpenSheet,
  onRetryImageAnalysis,
  onRetryPending,
  onSaveImageMemory,
  onSavePending,
  onStartVoice,
  onStopVoice,
  onSubmitComposer,
  pendingImageAnalysis,
  pendingResult,
  prototypeState,
  recording,
  userInput,
  visible
}: AtlasConversationOverlayProps) {
  const clarification = pendingResult?.clarificationNeeded ? pendingResult.clarificationQuestion : undefined;
  const showComposer = Boolean(pendingResult?.clarificationNeeded || (!pendingResult && !pendingImageAnalysis));

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <BlurView intensity={38} tint="light" style={StyleSheet.absoluteFill} />
      <View style={styles.scrim} />
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.topBar}>
          <Pressable style={styles.closeButton} onPress={onClose}>
            <X size={22} color={colors.text} strokeWidth={2.4} />
          </Pressable>
          <Text style={styles.title}>Atlas</Text>
          <View style={styles.closeButton} />
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.orbZone}>
            <AtlasOrb state={mode} meterLevel={meterLevel} size={124} />
            <Text style={styles.modeText}>{overlayModeLabel(mode, busy)}</Text>
          </View>

          {userInput ? <CoachMessageBubble role="user" content={userInput} /> : null}
          {clarification ? <CoachMessageBubble role="assistant" content={clarification} /> : null}
          {!clarification && assistantReply ? <CoachMessageBubble role="assistant" content={assistantReply} /> : null}

          {pendingResult?.meal ? (
            <MealConfirmationCard result={pendingResult} onCancel={onCancelPending} onRetry={onRetryPending} onSave={onSavePending} />
          ) : null}
          {pendingResult?.workout ? (
            <WorkoutConfirmationCard
              result={pendingResult}
              prototypeState={prototypeState}
              onCancel={onCancelPending}
              onRetry={onRetryPending}
              onSave={onSavePending}
            />
          ) : null}
          {pendingImageAnalysis ? (
            <FoodImageConfirmationCard
              analysis={pendingImageAnalysis}
              onApplyEdit={onApplyImageEdit}
              onLogMeal={onLogImageMeal}
              onRetry={onRetryImageAnalysis}
              onSaveMemory={onSaveImageMemory}
            />
          ) : null}
        </ScrollView>

        {showComposer ? (
          <View style={styles.composerDock}>
            <OverlayComposer
              busy={busy}
              recording={recording}
              value={composerValue}
              onChange={onChangeComposer}
              onOpenSheet={onOpenSheet}
              onStartVoice={onStartVoice}
              onStopVoice={onStopVoice}
              onSubmit={onSubmitComposer}
            />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function OverlayComposer({
  busy,
  recording,
  value,
  onChange,
  onOpenSheet,
  onStartVoice,
  onStopVoice,
  onSubmit
}: {
  busy: boolean;
  recording: boolean;
  value: string;
  onChange: (value: string) => void;
  onOpenSheet: () => void;
  onStartVoice: () => void;
  onStopVoice: () => void;
  onSubmit: () => void;
}) {
  if (recording) {
    return (
      <Pressable style={styles.stopControl} onPress={onStopVoice}>
        <Square size={18} color="#ffffff" fill="#ffffff" />
        <Text style={styles.stopControlText}>Stop and review</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.composer}>
      <Pressable style={styles.plusButton} onPress={onOpenSheet}>
        <Plus size={30} color={colors.text} strokeWidth={2} />
      </Pressable>
      <TextInput
        editable={!busy}
        placeholder="Ask Atlas anything..."
        placeholderTextColor={colors.textSubtle}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        style={styles.composerInput}
      />
      <Pressable style={styles.iconButton} onPress={onStartVoice}>
        <Mic size={24} color={colors.text} strokeWidth={2.4} />
      </Pressable>
      <Pressable disabled={busy || !value.trim()} style={[styles.sendButton, (!value.trim() || busy) && styles.disabled]} onPress={onSubmit}>
        <Send size={21} color="#ffffff" strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

function overlayModeLabel(mode: AtlasOrbState, busy: boolean) {
  if (busy || mode === "thinking") return "Thinking";
  if (mode === "listening") return "Listening";
  if (mode === "speaking") return "Speaking";
  if (mode === "confirming") return "Review with Atlas";
  return "Ready";
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.46)"
  },
  container: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 58,
    paddingBottom: 20
  },
  topBar: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.76)",
    alignItems: "center",
    justifyContent: "center"
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  },
  scroll: {
    flex: 1
  },
  scrollContent: {
    gap: 14,
    paddingTop: 12,
    paddingBottom: 108
  },
  orbZone: {
    alignItems: "center",
    gap: 6,
    paddingBottom: 4
  },
  modeText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "800"
  },
  composerDock: {
    position: "absolute",
    left: 18,
    right: 18,
    bottom: 24
  },
  composer: {
    minHeight: 62,
    borderRadius: 31,
    backgroundColor: "rgba(242,242,242,0.96)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 }
  },
  composerInput: {
    flex: 1,
    minHeight: 50,
    color: colors.text,
    fontSize: 17
  },
  plusButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center"
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center"
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center"
  },
  disabled: {
    opacity: 0.35
  },
  stopControl: {
    minHeight: 62,
    borderRadius: 31,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10
  },
  stopControlText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900"
  }
});
