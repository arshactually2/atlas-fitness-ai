import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  AppState,
  InteractionManager,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { Audio } from "expo-av";
import * as ImagePicker from "expo-image-picker";
import * as Speech from "expo-speech";
import Svg, { Circle } from "react-native-svg";
import {
  Apple,
  Barcode,
  Camera,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Home,
  Image as ImageIcon,
  Mic,
  Pencil,
  Plus,
  Send,
  Settings,
  Square,
  Trash2,
  Utensils,
  X
} from "lucide-react-native";
import { Screen } from "../../components/Screen";
import { todayISODate } from "../../lib/dates";
import { calculateTargets } from "../../lib/targets";
import { colors } from "../../theme/colors";
import type { MacroTotals, ParsedMeal, ParsedWorkout } from "../../types/domain";
import { createAtlasParsedResult } from "./atlasOrchestrator";
import { atlasAIClient, hasAtlasAIConfig } from "./atlasAIClient";
import {
  addFoodMemoryAlias,
  addCoachMessage,
  addMealLog,
  addNutritionLabel,
  addWorkoutLog,
  createDefaultPrototypeState,
  deleteFoodMemoryById,
  deleteMealLogById,
  deleteWorkoutLogById,
  loadPrototypeState,
  logsForDate,
  previousExercisePerformance,
  recentExerciseHistory,
  remainingForDate,
  resetPrototypeState,
  removeFoodMemoryAlias,
  savePrototypeState,
  searchFoodMemories,
  totalsForDate,
  updateUserProfile,
  updateFoodMemoryById,
  updateFoodMemoryNameOrMacros,
  updateMealLogById,
  updateWorkoutLogById,
  upsertFoodMemory,
  workoutSetCount,
  workoutSummaryForDate,
  workoutVolumeKg
} from "./atlasPrototypeStore";
import type { AtlasParsedResult, AtlasPrototypeState, FoodImageAnalysis, FoodImageMode, FoodMemory, NutritionLabelMemory, PrototypeMealLog, PrototypeUserProfile, PrototypeWorkoutLog } from "./atlasPrototypeTypes";
import { AtlasConversationOverlay } from "./AtlasConversationOverlay";
import { AtlasOrb } from "./AtlasOrb";
import { foodImageAnalysisToFoodMemory, foodImageAnalysisToNutritionLabel, foodImageAnalysisToParsedMeal } from "./foodImageMemory";
import { clampProgress, macroProgress, shiftISODate, weekDates } from "./nutritionDashboardUtils";

type TabKey = "home" | "nutrition" | "workouts" | "settings";
type CoachMode = "idle" | "listening" | "thinking" | "confirming" | "speaking";
type DebugEvent = {
  id: string;
  message: string;
  createdAt: string;
};
type ImagePickerStage = "idle" | "starting" | "permission" | "native_picker" | "analyzing" | "failed";
type PendingImagePickerRequest = {
  mode: FoodImageMode;
  source: "camera" | "library";
  origin: "sheet" | "debug";
};
type MemoryEditorPatch = Partial<Pick<FoodMemory, "name" | "serving" | "calories" | "protein" | "carbs" | "fat">> & {
  aliases?: string[];
  brand?: string;
};
type WorkoutEditorDraft = {
  rawInput: string;
  coachReply: string;
  parsed: ParsedWorkout;
};
type MealEditorDraft = {
  rawInput: string;
  coachReply: string;
  parsed: ParsedMeal;
};

export function DemoCoachScreen() {
  const recordingRef = useRef<Audio.Recording | null>(null);
  const imagePickerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [prototypeState, setPrototypeState] = useState<AtlasPrototypeState>(createDefaultPrototypeState());
  const [activeTab, setActiveTab] = useState<TabKey>("home");
  const [selectedDate, setSelectedDate] = useState(todayISODate());
  const [composerText, setComposerText] = useState("");
  const [conversationOpen, setConversationOpen] = useState(false);
  const [conversationReply, setConversationReply] = useState<string | undefined>();
  const [conversationUserInput, setConversationUserInput] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingResult, setPendingResult] = useState<AtlasParsedResult | null>(null);
  const [pendingImageAnalysis, setPendingImageAnalysis] = useState<FoodImageAnalysis | null>(null);
  const [pendingLabelImageUri, setPendingLabelImageUri] = useState<string | undefined>();
  const [pendingImageMode, setPendingImageMode] = useState<FoodImageMode | undefined>();
  const [pendingImageSource, setPendingImageSource] = useState<"camera" | "library" | undefined>();
  const [pendingImagePickerRequest, setPendingImagePickerRequest] = useState<PendingImagePickerRequest | null>(null);
  const [editingMeal, setEditingMeal] = useState<PrototypeMealLog | null>(null);
  const [editingWorkout, setEditingWorkout] = useState<PrototypeWorkoutLog | null>(null);
  const [imagePickerStage, setImagePickerStage] = useState<ImagePickerStage>("idle");
  const [debugEvents, setDebugEvents] = useState<DebugEvent[]>([]);
  const [recording, setRecording] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [meterLevel, setMeterLevel] = useState(0);

  useEffect(() => {
    loadPrototypeState().then(setPrototypeState);
  }, []);

  useEffect(() => {
    return () => clearImagePickerTimeout();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && imagePickerStage !== "idle" && !busy && !pendingImageAnalysis) {
        resetImagePickerFlow("foreground reset");
      }
    });
    return () => subscription.remove();
  }, [busy, imagePickerStage, pendingImageAnalysis]);

  useEffect(() => {
    if (!pendingImagePickerRequest || sheetOpen) return;

    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      delay(500).then(() => {
        if (cancelled) return;
        const request = pendingImagePickerRequest;
        setPendingImagePickerRequest(null);
        launchFoodImagePicker(request);
      });
    });

    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [pendingImagePickerRequest, sheetOpen]);

  const totals = useMemo(() => totalsForDate(prototypeState, selectedDate), [prototypeState, selectedDate]);
  const remaining = useMemo(() => remainingForDate(prototypeState, selectedDate), [prototypeState, selectedDate]);
  const dayLogs = useMemo(() => logsForDate(prototypeState, selectedDate), [prototypeState, selectedDate]);
  const mode: CoachMode = recording ? "listening" : busy ? "thinking" : speaking ? "speaking" : pendingResult ? "confirming" : "idle";

  const commitState = async (next: AtlasPrototypeState) => {
    setPrototypeState(next);
    await savePrototypeState(next);
  };

  const addDebugEvent = (message: string, details?: Record<string, unknown>) => {
    const createdAt = new Date().toLocaleTimeString();
    const detailText = details ? ` ${JSON.stringify(details)}` : "";
    setDebugEvents((events) => [
      {
        id: `debug-${Date.now()}-${events.length}`,
        message: `${message}${detailText}`,
        createdAt
      },
      ...events
    ].slice(0, 30));
  };

  const clearImagePickerTimeout = () => {
    if (imagePickerTimeoutRef.current) {
      clearTimeout(imagePickerTimeoutRef.current);
      imagePickerTimeoutRef.current = null;
    }
  };

  const setImagePickerStageWithDebug = (stage: ImagePickerStage, details?: Record<string, unknown>) => {
    setImagePickerStage(stage);
    addDebugEvent(`Image picker stage: ${stage}`, details);
  };

  const armImagePickerTimeout = (stage: ImagePickerStage) => {
    clearImagePickerTimeout();
    imagePickerTimeoutRef.current = setTimeout(() => {
      setBusy(false);
      setImagePickerStage("idle");
      setConversationReply("Image picker did not open. Try again from the plus menu.");
      addDebugEvent("Image picker timed out and lock was reset", { stage });
    }, 10000);
  };

  const resetImagePickerFlow = (reason = "manual reset") => {
    clearImagePickerTimeout();
    setImagePickerStage("idle");
    setBusy(false);
    setPendingImageMode(undefined);
    setPendingImageSource(undefined);
    setPendingImagePickerRequest(null);
    setPendingLabelImageUri(undefined);
    addDebugEvent("Image picker reset", { reason });
  };

  const openAddSheet = (source: string) => {
    if (imagePickerStage !== "idle" && !busy && !pendingImageAnalysis) {
      resetImagePickerFlow("opening add sheet with stale picker state");
    }
    addDebugEvent("Add sheet requested", { source, conversationOpen, activeTab });
    setSheetOpen(true);
  };

  const processInput = async (rawInput: string, source: "text" | "voice" | "image" = "text", forcedIntent?: AtlasParsedResult["intent"]) => {
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    addDebugEvent("Input submitted", { source, forcedIntent, length: trimmed.length });

    if (pendingLabelImageUri) {
      await saveManualNutritionLabel(trimmed, pendingLabelImageUri);
      return;
    }

    const memoryUpdate = parseMemoryUpdateCommand(trimmed);
    if (memoryUpdate) {
      setConversationOpen(true);
      setConversationUserInput(trimmed);
      setPendingResult(null);
      setPendingImageAnalysis(null);
      setBusy(true);
      try {
        const update = updateFoodMemoryNameOrMacros(prototypeState, memoryUpdate.matchText, {
          name: memoryUpdate.name,
          aliases: [memoryUpdate.matchText]
        });
        const reply = update.updated
          ? `Updated ${memoryUpdate.matchText} to ${update.updatedName ?? memoryUpdate.name} in Atlas memory.`
          : `I could not find ${memoryUpdate.matchText} in Atlas memory yet.`;
        const next = addCoachMessage(addCoachMessage(update.state, "user", trimmed), "assistant", reply);
        await commitState(next);
        setComposerText("");
        setConversationReply(reply);
        await speak(reply);
      } finally {
        setBusy(false);
      }
      return;
    }

    setConversationOpen(true);
    setConversationUserInput(trimmed);
    setConversationReply(undefined);
    setBusy(true);
    try {
      const result = await createAtlasParsedResult({ input: trimmed, state: prototypeState, source, forcedIntent });
      setComposerText("");

      if (result.intent === "coach_question" || result.intent === "correction" || result.intent === "nutrition_label_upload") {
        const withUser = addCoachMessage(prototypeState, "user", trimmed);
        const withAssistant = addCoachMessage(withUser, "assistant", result.coachReply);
        await commitState(withAssistant);
        setPendingResult(null);
        setConversationReply(result.coachReply);
        await speak(result.coachReply);
        return;
      }

      setPendingResult(result);
      setConversationReply(result.clarificationNeeded ? result.clarificationQuestion : "Review this before saving.");
      if (result.clarificationNeeded && result.clarificationQuestion) {
        await speak(result.clarificationQuestion);
      }
    } catch (error) {
      Alert.alert("Atlas could not process that", error instanceof Error ? error.message : "Try again.");
    } finally {
      setBusy(false);
    }
  };

  const answerClarification = async () => {
    if (!pendingResult || !composerText.trim()) return;
    const merged = `${pendingResult.rawInput}. Clarification: ${composerText.trim()}`;
    const intent = pendingResult.intent;
    setPendingResult(null);
    await processInput(merged, "text", intent);
  };

  const savePendingResult = async () => {
    if (!pendingResult || pendingResult.clarificationNeeded) return;

    const now = new Date().toISOString();
    let next = prototypeState;
    if (pendingResult.meal) {
      next = addMealLog(prototypeState, {
        id: `meal-${Date.now()}`,
        logDate: todayISODate(),
        source: pendingResult.transcript ? "voice" : "text",
        rawInput: pendingResult.rawInput,
        parsed: pendingResult.meal,
        coachReply: pendingResult.coachReply,
        createdAt: now
      });
    }

    if (pendingResult.workout) {
      next = addWorkoutLog(prototypeState, {
        id: `workout-${Date.now()}`,
        logDate: todayISODate(),
        source: pendingResult.transcript ? "voice" : "text",
        rawInput: pendingResult.rawInput,
        parsed: pendingResult.workout,
        coachReply: pendingResult.coachReply,
        createdAt: now
      });
    }

    await commitState(next);
    setPendingResult(null);
    setConversationReply(pendingResult.coachReply);
    await speak(pendingResult.coachReply);
  };

  const startRecording = async () => {
    addDebugEvent("Voice requested");
    if (!hasAtlasAIConfig) {
      Alert.alert("AI config needed", "Configure Supabase Edge Functions or add EXPO_PUBLIC_OPENAI_API_KEY for local testing.");
      return;
    }

    try {
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) throw new Error("Microphone permission is required.");

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: false,
        playThroughEarpieceAndroid: false
      });
      const result = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recordingRef.current = result.recording;
      result.recording.setProgressUpdateInterval(90);
      result.recording.setOnRecordingStatusUpdate((status) => setMeterLevel(normalizeMetering(status.metering)));
      setPendingResult(null);
      setConversationReply(undefined);
      setConversationUserInput("");
      setConversationOpen(true);
      setSheetOpen(false);
      setRecording(true);
    } catch (error) {
      Alert.alert("Voice failed", error instanceof Error ? error.message : "Try again.");
    }
  };

  const stopRecording = async () => {
    const recordingInstance = recordingRef.current;
    if (!recordingInstance) return;

    setRecording(false);
    setBusy(true);
    try {
      await recordingInstance.stopAndUnloadAsync();
      const uri = recordingInstance.getURI();
      recordingRef.current = null;
      setMeterLevel(0);
      await setPlaybackAudioMode();
      if (!uri) throw new Error("No recording file was created.");
      const transcript = await atlasAIClient.transcribeAudio(uri);
      await processInput(transcript, "voice");
    } catch (error) {
      Alert.alert("Atlas could not review audio", error instanceof Error ? error.message : "Try again.");
    } finally {
      setBusy(false);
    }
  };

  const pickNutritionLabel = async () => {
    addDebugEvent("Upload nutrition label tapped");
    queueFoodImagePicker({ mode: "nutrition_label", source: "library", origin: "sheet" });
  };

  const takeNutritionLabel = async () => {
    addDebugEvent("Take nutrition label tapped");
    queueFoodImagePicker({ mode: "nutrition_label", source: "camera", origin: "sheet" });
  };

  const pickFoodImage = async () => {
    addDebugEvent("Upload food/package tapped");
    queueFoodImagePicker({ mode: "food_package", source: "library", origin: "sheet" });
  };

  const takeFoodImage = async () => {
    addDebugEvent("Take food/package tapped");
    queueFoodImagePicker({ mode: "food_package", source: "camera", origin: "sheet" });
  };

  const testCameraPicker = () => {
    addDebugEvent("Debug test camera tapped");
    queueFoodImagePicker({ mode: "food_package", source: "camera", origin: "debug" });
  };

  const testLibraryPicker = () => {
    addDebugEvent("Debug test library tapped");
    queueFoodImagePicker({ mode: "food_package", source: "library", origin: "debug" });
  };

  const queueFoodImagePicker = (request: PendingImagePickerRequest) => {
    if (imagePickerStage !== "idle") {
      addDebugEvent("Image picker request ignored because another flow is active", {
        mode: request.mode,
        origin: request.origin,
        source: request.source,
        stage: imagePickerStage
      });
      return;
    }
    setPendingImagePickerRequest(request);
    setSheetOpen(false);
    setConversationOpen(true);
    setConversationUserInput(imageModeUserMessage(request.mode, request.source));
    setConversationReply(request.source === "camera" ? "Opening camera..." : "Opening photo library...");
    addDebugEvent("Image picker request queued", request);
  };

  const launchFoodImagePicker = async ({ mode, origin, source }: PendingImagePickerRequest) => {
    if (imagePickerStage !== "idle") {
      addDebugEvent("Image picker launch ignored because another flow is active", { mode, origin, source, stage: imagePickerStage });
      return;
    }
    setImagePickerStageWithDebug("starting", { mode, origin, source });
    setSheetOpen(false);
    setPendingResult(null);
    setPendingImageAnalysis(null);
    setPendingLabelImageUri(undefined);
    setPendingImageMode(mode);
    setPendingImageSource(source);
    setComposerText("");

    let selectedImageUri: string | undefined;
    try {
      await delay(origin === "sheet" ? 500 : 80);
      setImagePickerStageWithDebug("permission", { source });
      armImagePickerTimeout("permission");
      const permission =
        source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      clearImagePickerTimeout();
      addDebugEvent("Image picker permission result", { source, granted: permission.granted, status: permission.status });
      if (!permission.granted) {
        Alert.alert(source === "camera" ? "Camera permission needed" : "Photos permission needed", "Atlas needs access to read food images and labels.");
        setImagePickerStageWithDebug("idle", { reason: "permission denied" });
        return;
      }

      setImagePickerStageWithDebug("native_picker", { source });
      addDebugEvent(source === "camera" ? "Camera launch starting" : "Library launch starting", { origin });
      armImagePickerTimeout("native_picker");
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              allowsEditing: false,
              quality: 0.9,
              mediaTypes: ["images"]
            })
          : await ImagePicker.launchImageLibraryAsync({
              allowsEditing: false,
              quality: 0.9,
              mediaTypes: ["images"]
            });
      clearImagePickerTimeout();
      addDebugEvent(source === "camera" ? "Camera launch returned" : "Library launch returned", {
        assets: result.assets?.length ?? 0,
        canceled: result.canceled
      });

      addDebugEvent("Image picker returned", { canceled: result.canceled, assets: result.assets?.length ?? 0 });
      if (result.canceled || !result.assets[0]?.uri) {
        addDebugEvent("Image picker canceled or empty");
        setImagePickerStageWithDebug("idle", { reason: "picker canceled or empty" });
        return;
      }

      const imageUri = result.assets[0].uri;
      selectedImageUri = imageUri;
      addDebugEvent("Image selected", { mode, source, uriStart: imageUri.slice(0, 32) });
      setConversationOpen(true);
      setConversationUserInput(imageModeUserMessage(mode, source));
      setConversationReply("Reading image...");
      setBusy(true);
      setImagePickerStageWithDebug("analyzing", { mode, source });
      const analysis = await atlasAIClient.analyzeFoodImage(imageUri, mode);
      setPendingImageAnalysis(analysis);
      setConversationReply(imageAnalysisReply(analysis));
      addDebugEvent("Image analysis succeeded", { name: analysis.name, mode: analysis.mode, confidence: analysis.confidence });
      setImagePickerStageWithDebug("idle", { reason: "analysis complete" });
    } catch (error) {
      clearImagePickerTimeout();
      addDebugEvent("Image picker/analysis failed", { message: error instanceof Error ? error.message.slice(0, 180) : "unknown" });
      setImagePickerStageWithDebug("failed", { source, mode });
      setConversationOpen(true);
      setConversationUserInput(imageModeUserMessage(mode, source));
      const imageUri = selectedImageUri;
      if (imageUri) {
        setPendingLabelImageUri(imageUri);
        setPendingImageAnalysis(manualImageAnalysis(mode, imageUri));
        setConversationReply("Could not read image. Enter the details manually below, or retry with a clearer photo.");
      } else {
        setConversationReply("Could not open or read that image. Please try again from the plus menu.");
      }
    } finally {
      setBusy(false);
      clearImagePickerTimeout();
      setImagePickerStage("idle");
      addDebugEvent("Image picker flow finished", { finalStage: "idle" });
    }
  };

  const saveManualNutritionLabel = async (input: string, imageUri: string) => {
    const label = manualNutritionLabel(input, imageUri);
    const reply = `I remembered ${label.name}. Next time you mention it, I will use those label macros first.`;
    const next = addCoachMessage(addCoachMessage(addNutritionLabel(prototypeState, label), "user", input), "assistant", reply);
    setPendingLabelImageUri(undefined);
    setComposerText("");
    await commitState(next);
    await speak(reply);
  };

  const resetPrototype = async () => {
    const next = await resetPrototypeState();
    setPrototypeState(next);
    setSelectedDate(todayISODate());
    setPendingResult(null);
    addDebugEvent("Prototype data reset");
  };

  const closeConversation = () => {
    setConversationOpen(false);
    setPendingResult(null);
    setPendingImageAnalysis(null);
    setPendingLabelImageUri(undefined);
    setPendingImageMode(undefined);
    setPendingImageSource(undefined);
    setConversationReply(undefined);
    setComposerText("");
  };

  const retryPendingResult = () => {
    if (!pendingResult) return;
    setComposerText(pendingResult.rawInput);
    setPendingResult(null);
    setConversationReply(undefined);
  };

  const submitConversationComposer = () => {
    if (pendingLabelImageUri && pendingImageAnalysis) {
      const nextAnalysis = mergeManualImageDetails(pendingImageAnalysis, composerText);
      setPendingImageAnalysis(nextAnalysis);
      setPendingLabelImageUri(undefined);
      setComposerText("");
      setConversationReply(imageAnalysisReply(nextAnalysis));
      return;
    }
    if (pendingResult?.clarificationNeeded) {
      answerClarification();
      return;
    }
    processInput(composerText, "text");
  };

  const saveImageMemory = async () => {
    if (!pendingImageAnalysis) return;
    const label = foodImageAnalysisToNutritionLabel(pendingImageAnalysis);
    const memory = foodImageAnalysisToFoodMemory(
      pendingImageAnalysis,
      pendingImageAnalysis.mode === "prepared_food" ? "manual" : "nutrition_label"
    );
    const withMemory =
      pendingImageAnalysis.mode === "nutrition_label" || pendingImageAnalysis.mode === "food_package"
        ? addNutritionLabel(prototypeState, label)
        : upsertFoodMemory(prototypeState, memory);
    const reply = savedMemoryReply(pendingImageAnalysis.name, pendingImageAnalysis.serving);
    const next = addCoachMessage(addCoachMessage(withMemory, "user", imageModeUserMessage(pendingImageAnalysis.mode, pendingImageSource ?? "library")), "assistant", reply);
    await commitState(next);
    addDebugEvent("Image memory saved", { name: pendingImageAnalysis.name, mode: pendingImageAnalysis.mode });
    setPendingImageAnalysis(null);
    setPendingLabelImageUri(undefined);
    setComposerText("");
    setConversationReply(reply);
    await speak(reply);
  };

  const updateNutritionMemory = async (id: string, patch: MemoryEditorPatch) => {
    const update = updateFoodMemoryById(prototypeState, id, patch);
    if (!update.updated) {
      Alert.alert("Memory not found", "Atlas could not find that memory anymore.");
      return;
    }
    await commitState(update.state);
    addDebugEvent("Nutrition memory updated", { id, name: update.updatedName });
  };

  const addNutritionMemoryAlias = async (id: string, alias: string) => {
    const update = addFoodMemoryAlias(prototypeState, id, alias);
    if (!update.updated) {
      Alert.alert("Alias not saved", "Atlas could not find that memory or the alias was empty.");
      return;
    }
    await commitState(update.state);
    addDebugEvent("Nutrition memory alias added", { id, alias });
  };

  const removeNutritionMemoryAlias = async (id: string, alias: string) => {
    const update = removeFoodMemoryAlias(prototypeState, id, alias);
    if (!update.updated) return;
    await commitState(update.state);
    addDebugEvent("Nutrition memory alias removed", { id, alias });
  };

  const saveUserProfile = async (patch: Partial<PrototypeUserProfile>) => {
    const next = updateUserProfile(prototypeState, patch);
    await commitState(next);
    addDebugEvent("Profile updated", { goal: next.userProfile.goal, calories: next.userProfile.targets.calories });
  };

  const deleteNutritionMemory = (id: string, name: string) => {
    Alert.alert("Delete memory?", `Remove ${name} from Atlas memory?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const result = deleteFoodMemoryById(prototypeState, id);
          if (!result.deleted) {
            Alert.alert("Memory not found", "Atlas could not find that memory anymore.");
            return;
          }
          await commitState(result.state);
          addDebugEvent("Nutrition memory deleted", { id, name });
        }
      }
    ]);
  };

  const updateMealLog = async (id: string, draft: MealEditorDraft) => {
    const update = updateMealLogById(prototypeState, id, {
      rawInput: draft.rawInput.trim(),
      coachReply: draft.coachReply.trim(),
      parsed: sanitizeMealDraft(draft.parsed)
    });
    if (!update.updated) {
      Alert.alert("Meal not found", "Atlas could not find that meal anymore.");
      return;
    }

    await commitState(update.state);
    setEditingMeal(null);
    addDebugEvent("Meal updated", { id, foods: draft.parsed.foods.length });
  };

  const deleteMealLog = (log: PrototypeMealLog) => {
    Alert.alert("Delete meal?", `Remove ${mealLogTitle(log)} from Atlas?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const result = deleteMealLogById(prototypeState, log.id);
          if (!result.deleted) {
            Alert.alert("Meal not found", "Atlas could not find that meal anymore.");
            return;
          }
          await commitState(result.state);
          if (editingMeal?.id === log.id) setEditingMeal(null);
          addDebugEvent("Meal deleted", { id: log.id });
        }
      }
    ]);
  };

  const updateWorkoutLog = async (id: string, draft: WorkoutEditorDraft) => {
    const update = updateWorkoutLogById(prototypeState, id, {
      rawInput: draft.rawInput.trim(),
      coachReply: draft.coachReply.trim(),
      parsed: sanitizeWorkoutDraft(draft.parsed)
    });
    if (!update.updated) {
      Alert.alert("Workout not found", "Atlas could not find that workout anymore.");
      return;
    }

    await commitState(update.state);
    setEditingWorkout(null);
    addDebugEvent("Workout updated", { id, exercises: draft.parsed.exercises.length });
  };

  const deleteWorkoutLog = (log: PrototypeWorkoutLog) => {
    Alert.alert("Delete workout?", `Remove ${sessionTitle(log.logDate)} from Atlas?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const result = deleteWorkoutLogById(prototypeState, log.id);
          if (!result.deleted) {
            Alert.alert("Workout not found", "Atlas could not find that workout anymore.");
            return;
          }
          await commitState(result.state);
          if (editingWorkout?.id === log.id) setEditingWorkout(null);
          addDebugEvent("Workout deleted", { id: log.id });
        }
      }
    ]);
  };

  const logImageMeal = async () => {
    if (!pendingImageAnalysis) return;
    const parsed = foodImageAnalysisToParsedMeal(pendingImageAnalysis);
    const reply = `Logged ${Math.round(parsed.calories)} calories from the food photo.`;
    const next = addMealLog(prototypeState, {
      id: `meal-image-${Date.now()}`,
      logDate: todayISODate(),
      source: "image",
      rawInput: `Food image: ${pendingImageAnalysis.name}`,
      parsed,
      coachReply: reply,
      createdAt: new Date().toISOString()
    });
    await commitState(next);
    addDebugEvent("Image meal logged", { name: pendingImageAnalysis.name, calories: parsed.calories });
    setPendingImageAnalysis(null);
    setPendingLabelImageUri(undefined);
    setComposerText("");
    setConversationReply(reply);
    await speak(reply);
  };

  const applyImageEdit = (nextAnalysis: FoodImageAnalysis) => {
    setPendingImageAnalysis(nextAnalysis);
    setPendingLabelImageUri(undefined);
    setComposerText("");
    setConversationReply(imageAnalysisReply(nextAnalysis));
    addDebugEvent("Image analysis edited", { name: nextAnalysis.name, calories: nextAnalysis.calories });
  };

  const retryImageAnalysis = async () => {
    if (!pendingImageAnalysis) return;
    addDebugEvent("Retry image analysis requested", { mode: pendingImageAnalysis.mode });
    const { imageUri, mode } = pendingImageAnalysis;
    setPendingImageAnalysis(null);
    setPendingLabelImageUri(undefined);
    setConversationReply("Reading image again...");
    setBusy(true);
    try {
      const analysis = await atlasAIClient.analyzeFoodImage(imageUri, mode);
      setPendingImageAnalysis(analysis);
      setConversationReply(imageAnalysisReply(analysis));
      addDebugEvent("Retry image analysis succeeded", { name: analysis.name, confidence: analysis.confidence });
    } catch {
      setPendingImageAnalysis(manualImageAnalysis(mode, imageUri));
      setPendingLabelImageUri(imageUri);
      setConversationReply("I still could not read that clearly. Add the details manually.");
      addDebugEvent("Retry image analysis failed");
    } finally {
      setBusy(false);
    }
  };

  const content =
    activeTab === "home" ? (
      <HomeTab
        mode={mode}
        remaining={remaining}
        state={prototypeState}
        meterLevel={meterLevel}
      />
    ) : activeTab === "nutrition" ? (
      <NutritionTab
        dayLogs={dayLogs}
        onDeleteMeal={deleteMealLog}
        onAddMemoryAlias={addNutritionMemoryAlias}
        onDeleteMemory={deleteNutritionMemory}
        onEditMeal={setEditingMeal}
        onRemoveMemoryAlias={removeNutritionMemoryAlias}
        onSelectDate={setSelectedDate}
        onUpdateMemory={updateNutritionMemory}
        remaining={remaining}
        selectedDate={selectedDate}
        state={prototypeState}
        totals={totals}
      />
    ) : activeTab === "workouts" ? (
      <WorkoutsTab
        dayLogs={dayLogs}
        onDeleteWorkout={deleteWorkoutLog}
        onEditWorkout={setEditingWorkout}
        onSelectDate={setSelectedDate}
        selectedDate={selectedDate}
        state={prototypeState}
      />
    ) : (
      <SettingsTab
        debugEvents={debugEvents}
        debugStatus={{
          activeTab,
          busy,
          conversationOpen,
          hasAIConfig: hasAtlasAIConfig,
          imagePickerStage,
          pickerRequest: pendingImagePickerRequest ? `${pendingImagePickerRequest.source}/${pendingImagePickerRequest.origin}` : "none",
          pendingImage: pendingImageAnalysis?.name ?? "none",
          pendingImageMode: pendingImageAnalysis?.mode ?? pendingImageMode ?? "none",
          recording,
          sheetOpen
        }}
        state={prototypeState}
        onClearDebug={() => setDebugEvents([])}
        onSaveProfile={saveUserProfile}
        onResetImagePicker={() => resetImagePickerFlow("settings button")}
        onReset={resetPrototype}
        onTestCamera={testCameraPicker}
        onTestLibrary={testLibraryPicker}
      />
    );

  return (
    <KeyboardAvoidingView style={styles.appShell} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen scroll={activeTab !== "home"} style={[styles.screen, activeTab === "home" && styles.homeScreen]}>
        {content}
      </Screen>
      {activeTab === "home" && !conversationOpen ? (
        <View style={styles.composerDock}>
          <Composer
            busy={busy}
            pendingLabelImageUri={pendingLabelImageUri}
            recording={mode === "listening"}
            value={composerText}
            onChange={setComposerText}
            onOpenSheet={() => openAddSheet("home-composer")}
            onStartVoice={startRecording}
            onStopVoice={stopRecording}
            onSubmit={() => processInput(composerText, "text")}
          />
        </View>
      ) : null}
      {!conversationOpen ? <TabBar activeTab={activeTab} onChange={setActiveTab} /> : null}
      <AtlasConversationOverlay
        assistantReply={conversationReply}
        busy={busy}
        composerValue={composerText}
        meterLevel={meterLevel}
        mode={mode}
        pendingImageAnalysis={pendingImageAnalysis}
        pendingResult={pendingResult}
        prototypeState={prototypeState}
        recording={recording}
        userInput={conversationUserInput}
        visible={conversationOpen}
        onCancelPending={closeConversation}
        onChangeComposer={setComposerText}
        onClose={closeConversation}
        onOpenSheet={() => openAddSheet("overlay-composer")}
        onApplyImageEdit={applyImageEdit}
        onLogImageMeal={logImageMeal}
        onRetryImageAnalysis={retryImageAnalysis}
        onRetryPending={retryPendingResult}
        onSaveImageMemory={saveImageMemory}
        onSavePending={savePendingResult}
        onStartVoice={startRecording}
        onStopVoice={stopRecording}
        onSubmitComposer={submitConversationComposer}
      />
      <ActionSheet
        open={sheetOpen}
        onClose={() => {
          addDebugEvent("Add sheet closed");
          setSheetOpen(false);
        }}
        onSpeak={startRecording}
        onTakeFood={takeFoodImage}
        onTakeLabel={takeNutritionLabel}
        onText={() => {
          setSheetOpen(false);
          setPendingResult(null);
        }}
        onUploadFood={pickFoodImage}
        onUploadLabel={pickNutritionLabel}
      />
      <MealEditModal
        log={editingMeal}
        visible={Boolean(editingMeal)}
        onClose={() => setEditingMeal(null)}
        onDelete={deleteMealLog}
        onSave={updateMealLog}
      />
      <WorkoutEditModal
        log={editingWorkout}
        visible={Boolean(editingWorkout)}
        onClose={() => setEditingWorkout(null)}
        onDelete={deleteWorkoutLog}
        onSave={updateWorkoutLog}
      />
    </KeyboardAvoidingView>
  );
}

function HomeTab(props: {
  mode: CoachMode;
  remaining: MacroTotals;
  state: AtlasPrototypeState;
  meterLevel: number;
}) {
  const lastMessages = props.state.coachMessages.slice(-2);
  const caloriesLeft = Math.max(0, Math.round(props.remaining.calories));
  const proteinLeft = Math.max(0, Math.round(props.remaining.protein));
  const carbsLeft = Math.max(0, Math.round(props.remaining.carbs));
  const fatLeft = Math.max(0, Math.round(props.remaining.fat));
  const calorieTarget = Math.round(props.state.userProfile.targets.calories);
  const caloriesConsumed = Math.max(0, calorieTarget - Math.round(props.remaining.calories));

  return (
    <View style={styles.homeRoot}>
      <View style={styles.homeHeader}>
        <View style={styles.homeHeaderCopy}>
          <Text style={styles.homeDate}>{formatHeaderDate(todayISODate())}</Text>
          <View style={styles.homeTitleRow}>
            <Text style={styles.homeTitle}>Atlas</Text>
            <View style={styles.homeStatusDot} />
          </View>
          <Text style={styles.homeSubtitle}>Ready to log meals, workouts, or memory.</Text>
        </View>
        <View style={styles.dailyPill}>
          <Text style={styles.dailyPillLabel}>Today</Text>
          <Text style={styles.dailyPillValue} numberOfLines={1} adjustsFontSizeToFit>
            {caloriesLeft}
          </Text>
          <Text style={styles.dailyPillSubLabel}>cal left</Text>
          <Text style={styles.dailyPillMeta} numberOfLines={1}>
            {caloriesConsumed}/{calorieTarget}
          </Text>
        </View>
      </View>

      <View style={styles.coachArea}>
        <AtlasOrb state={props.mode} meterLevel={props.meterLevel} size={196} />
        <Text style={styles.modeText}>{modeLabel(props.mode)}</Text>
        <View style={styles.tinyMacroRow}>
          <Text style={styles.tinyMacroText}>{proteinLeft}g protein left</Text>
          <Text style={styles.tinyMacroDivider}>·</Text>
          <Text style={styles.tinyMacroText}>{carbsLeft}g carbs</Text>
          <Text style={styles.tinyMacroDivider}>·</Text>
          <Text style={styles.tinyMacroText}>{fatLeft}g fat</Text>
        </View>
        {lastMessages.length ? (
          <View style={styles.messageStack}>
            {lastMessages.map((message) => (
              <View key={message.id} style={[styles.bubble, message.role === "user" ? styles.userBubble : styles.assistantBubble]}>
                <Text style={styles.bubbleText} numberOfLines={2}>
                  {message.content}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function NutritionTab({
  dayLogs,
  onDeleteMeal,
  onAddMemoryAlias,
  onDeleteMemory,
  onEditMeal,
  onRemoveMemoryAlias,
  onSelectDate,
  onUpdateMemory,
  remaining,
  selectedDate,
  state,
  totals
}: {
  dayLogs: ReturnType<typeof logsForDate>;
  onDeleteMeal: (log: PrototypeMealLog) => void;
  onAddMemoryAlias: (id: string, alias: string) => void;
  onDeleteMemory: (id: string, name: string) => void;
  onEditMeal: (log: PrototypeMealLog) => void;
  onRemoveMemoryAlias: (id: string, alias: string) => void;
  onSelectDate: (date: string) => void;
  onUpdateMemory: (id: string, patch: MemoryEditorPatch) => void;
  remaining: MacroTotals;
  selectedDate: string;
  state: AtlasPrototypeState;
  totals: MacroTotals;
}) {
  const labelIds = new Set(state.nutritionLabels.map((label) => label.id));
  const foodMemories = state.foodMemories.filter((memory) => !labelIds.has(memory.id));
  const [memoryOpen, setMemoryOpen] = useState(false);
  const mealDates = new Set(state.mealLogs.map((log) => log.logDate));

  return (
    <View style={styles.tabContent}>
      <Header selectedDate={selectedDate} title="Nutrition" />
      <DateStrip selectedDate={selectedDate} onSelect={onSelectDate} activityDates={mealDates} />
      <CalorieRingCard consumed={totals.calories} remaining={remaining.calories} target={state.userProfile.targets.calories} />
      <MacroRingGrid remaining={remaining} targets={state.userProfile.targets} totals={totals} />
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Meals</Text>
        <Text style={styles.sectionMeta}>{dayLogs.meals.length} saved</Text>
      </View>
      {dayLogs.meals.length ? (
        dayLogs.meals.map((log) => (
          <CompactMealLogCard
            key={log.id}
            log={log}
            onDelete={() => onDeleteMeal(log)}
            onEdit={() => onEditMeal(log)}
          />
        ))
      ) : (
        <EmptyState text="No meals saved for this day." />
      )}
      <NutritionMemoryEntryCard
        foodCount={foodMemories.length}
        labelCount={state.nutritionLabels.length}
        onPress={() => setMemoryOpen(true)}
      />
      <NutritionMemoryModal
        foodMemories={foodMemories}
        labels={state.nutritionLabels}
        visible={memoryOpen}
        onClose={() => setMemoryOpen(false)}
        onAddAlias={onAddMemoryAlias}
        onDelete={onDeleteMemory}
        onRemoveAlias={onRemoveMemoryAlias}
        onUpdate={onUpdateMemory}
      />
    </View>
  );
}

function WorkoutsTab({
  dayLogs,
  onDeleteWorkout,
  onEditWorkout,
  onSelectDate,
  selectedDate,
  state
}: {
  dayLogs: ReturnType<typeof logsForDate>;
  onDeleteWorkout: (log: PrototypeWorkoutLog) => void;
  onEditWorkout: (log: PrototypeWorkoutLog) => void;
  onSelectDate: (date: string) => void;
  selectedDate: string;
  state: AtlasPrototypeState;
}) {
  const summary = workoutSummaryForDate(state, selectedDate);
  const history = recentExerciseHistory(state, 6);

  return (
    <View style={styles.tabContent}>
      <Header selectedDate={selectedDate} title="Workouts" />
      <DateStrip selectedDate={selectedDate} onSelect={onSelectDate} />
      <View style={styles.workoutHero}>
        <View>
          <Text style={styles.workoutHeroValue}>{summary.workoutCount}</Text>
          <Text style={styles.metricLabel}>session{summary.workoutCount === 1 ? "" : "s"}</Text>
        </View>
        <View style={styles.workoutStatGrid}>
          <WorkoutStat label="Sets" value={summary.setCount} />
          <WorkoutStat label="Volume" value={`${formatNumber(summary.totalVolumeKg)} kg`} />
          <WorkoutStat label="Exercises" value={summary.exerciseCount} />
        </View>
      </View>
      {dayLogs.workouts.length ? (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Sessions</Text>
            <Text style={styles.sectionMeta}>{dayLogs.workouts.length} saved</Text>
          </View>
          {dayLogs.workouts.map((log) => (
            <WorkoutSessionCard
              key={log.id}
              log={log}
              state={state}
              onDelete={() => onDeleteWorkout(log)}
              onEdit={() => onEditWorkout(log)}
            />
          ))}
        </>
      ) : (
        <EmptyState text="No workout saved for this day. Tell Atlas what you trained." />
      )}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Exercise History</Text>
        <Text style={styles.sectionMeta}>{history.length} recent</Text>
      </View>
      {history.length ? (
        history.map((item) => (
          <View key={`${item.name}-${item.lastPerformedAt}`} style={styles.historyRow}>
            <View style={styles.memoryTitleBlock}>
              <Text style={styles.bodyStrong}>{titleCase(item.name)}</Text>
              <Text style={styles.bodyMuted}>
                Last {formatSet(item.topSet)} · {formatNumber(item.volumeKg)} kg volume
              </Text>
            </View>
            <Text style={styles.memoryChip}>{formatShortDate(item.lastPerformedAt)}</Text>
          </View>
        ))
      ) : (
        <EmptyState text="Saved workouts will build exercise history here." />
      )}
    </View>
  );
}

function WorkoutStat({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={styles.workoutStat}>
      <Text style={styles.workoutStatValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.workoutStatLabel}>{label}</Text>
    </View>
  );
}

function SettingsTab({
  debugEvents,
  debugStatus,
  state,
  onClearDebug,
  onSaveProfile,
  onResetImagePicker,
  onReset,
  onTestCamera,
  onTestLibrary
}: {
  debugEvents: DebugEvent[];
  debugStatus: Record<string, string | number | boolean>;
  state: AtlasPrototypeState;
  onClearDebug: () => void;
  onSaveProfile: (patch: Partial<PrototypeUserProfile>) => void;
  onResetImagePicker: () => void;
  onReset: () => void;
  onTestCamera: () => void;
  onTestLibrary: () => void;
}) {
  return (
    <View style={styles.tabContent}>
      <Header selectedDate={todayISODate()} title="Settings" />
      <ProfileGoalsCard profile={state.userProfile} onSave={onSaveProfile} />
      <View style={styles.settingsCard}>
        <Text style={styles.sectionTitle}>Local Prototype Store</Text>
        <Text style={styles.body}>Meals, workouts, coach chat, labels, and food memory are stored in versioned AsyncStorage for Expo Go testing.</Text>
      </View>
      <View style={styles.settingsCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Debug</Text>
          <View style={styles.smallButtonRow}>
            <Pressable style={styles.smallButton} onPress={onResetImagePicker}>
              <Text style={styles.smallButtonText}>Reset picker</Text>
            </Pressable>
            <Pressable style={styles.smallButton} onPress={onClearDebug}>
              <Text style={styles.smallButtonText}>Clear</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.debugGrid}>
          {Object.entries(debugStatus).map(([key, value]) => (
            <View key={key} style={styles.debugPill}>
              <Text style={styles.debugKey}>{key}</Text>
              <Text style={styles.debugValue}>{String(value)}</Text>
            </View>
          ))}
        </View>
        <View style={styles.debugActionRow}>
          <Pressable style={styles.secondaryDebugButton} onPress={onTestLibrary}>
            <Text style={styles.secondaryDebugButtonText}>Test library</Text>
          </Pressable>
          <Pressable style={styles.secondaryDebugButton} onPress={onTestCamera}>
            <Text style={styles.secondaryDebugButtonText}>Test camera</Text>
          </Pressable>
        </View>
        <Text style={styles.bodyMuted}>Recent events</Text>
        {debugEvents.length ? (
          debugEvents.slice(0, 12).map((event) => (
            <View key={event.id} style={styles.debugEvent}>
              <Text style={styles.debugTime}>{event.createdAt}</Text>
              <Text style={styles.debugMessage}>{event.message}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.bodyMuted}>No debug events yet. Tap + on Home, then come back here.</Text>
        )}
      </View>
      <Pressable style={styles.dangerButton} onPress={onReset}>
        <Text style={styles.dangerButtonText}>Reset prototype data</Text>
      </Pressable>
    </View>
  );
}

function ProfileGoalsCard({ profile, onSave }: { profile: PrototypeUserProfile; onSave: (patch: Partial<PrototypeUserProfile>) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => profileDraft(profile));

  useEffect(() => {
    setDraft(profileDraft(profile));
    setEditing(false);
  }, [
    profile.age,
    profile.heightCm,
    profile.weightKg,
    profile.goal,
    profile.activityLevel,
    profile.trainingExperience,
    profile.trainingSplit,
    profile.dietaryPreferences,
    profile.usualFoods,
    profile.supplements,
    profile.targets.calories,
    profile.targets.protein,
    profile.targets.carbs,
    profile.targets.fat,
    profile.trainingDays?.join(",")
  ]);

  const setDraftValue = (key: keyof ReturnType<typeof profileDraft>, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const applySuggestedTargets = () => {
    const targets = calculateTargets({
      goal: draft.goal,
      heightCm: numberFromDraft(draft.heightCm),
      weightKg: numberFromDraft(draft.weightKg),
      birthYear: new Date().getFullYear() - numberFromDraft(draft.age),
      activityLevel: draft.activityLevel
    });
    setDraft((current) => ({
      ...current,
      calories: String(targets.calories),
      protein: String(targets.protein),
      carbs: String(targets.carbs),
      fat: String(targets.fat)
    }));
  };

  const save = () => {
    onSave({
      age: numberFromDraft(draft.age),
      heightCm: numberFromDraft(draft.heightCm),
      weightKg: numberFromDraft(draft.weightKg),
      goal: draft.goal as PrototypeUserProfile["goal"],
      activityLevel: draft.activityLevel.trim() || "lightly_active",
      trainingExperience: draft.trainingExperience.trim() || "intermediate",
      trainingDays: splitList(draft.trainingDays),
      trainingSplit: draft.trainingSplit.trim(),
      dietaryPreferences: draft.dietaryPreferences.trim(),
      usualFoods: draft.usualFoods.trim(),
      supplements: draft.supplements.trim(),
      targets: {
        calories: numberFromDraft(draft.calories),
        protein: numberFromDraft(draft.protein),
        carbs: numberFromDraft(draft.carbs),
        fat: numberFromDraft(draft.fat)
      }
    });
    setEditing(false);
  };

  return (
    <View style={styles.settingsCard}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Profile & Goals</Text>
        <Pressable style={styles.smallButton} onPress={() => setEditing((value) => !value)}>
          <Text style={styles.smallButtonText}>{editing ? "Cancel" : "Edit"}</Text>
        </Pressable>
      </View>
      {editing ? (
        <View style={styles.profileEditForm}>
          <View style={styles.goalRow}>
            {(["cut", "maintain", "bulk"] as const).map((goal) => (
              <Pressable
                key={goal}
                style={[styles.goalPill, draft.goal === goal && styles.goalPillActive]}
                onPress={() => setDraftValue("goal", goal)}
              >
                <Text style={[styles.goalPillText, draft.goal === goal && styles.goalPillTextActive]}>{titleCase(goal)}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.profileGrid}>
            <MemoryEditField keyboardType="numeric" label="Age" value={draft.age} onChange={(value) => setDraftValue("age", value)} />
            <MemoryEditField keyboardType="numeric" label="Height cm" value={draft.heightCm} onChange={(value) => setDraftValue("heightCm", value)} />
            <MemoryEditField keyboardType="numeric" label="Weight kg" value={draft.weightKg} onChange={(value) => setDraftValue("weightKg", value)} />
          </View>
          <MemoryEditField label="Activity level" value={draft.activityLevel} onChange={(value) => setDraftValue("activityLevel", value)} />
          <MemoryEditField label="Training experience" value={draft.trainingExperience} onChange={(value) => setDraftValue("trainingExperience", value)} />
          <MemoryEditField label="Training days" value={draft.trainingDays} onChange={(value) => setDraftValue("trainingDays", value)} />
          <MemoryEditField label="Training split" value={draft.trainingSplit} onChange={(value) => setDraftValue("trainingSplit", value)} />
          <View style={styles.profileGrid}>
            <MemoryEditField keyboardType="numeric" label="Calories" value={draft.calories} onChange={(value) => setDraftValue("calories", value)} />
            <MemoryEditField keyboardType="numeric" label="Protein" value={draft.protein} onChange={(value) => setDraftValue("protein", value)} />
            <MemoryEditField keyboardType="numeric" label="Carbs" value={draft.carbs} onChange={(value) => setDraftValue("carbs", value)} />
            <MemoryEditField keyboardType="numeric" label="Fat" value={draft.fat} onChange={(value) => setDraftValue("fat", value)} />
          </View>
          <MemoryEditField label="Diet preferences" value={draft.dietaryPreferences} onChange={(value) => setDraftValue("dietaryPreferences", value)} />
          <MemoryEditField label="Usual foods" value={draft.usualFoods} onChange={(value) => setDraftValue("usualFoods", value)} />
          <MemoryEditField label="Supplements" value={draft.supplements} onChange={(value) => setDraftValue("supplements", value)} />
          <View style={styles.memoryActions}>
            <Pressable style={styles.memorySecondaryAction} onPress={applySuggestedTargets}>
              <Text style={styles.memoryActionText}>Suggest targets</Text>
            </Pressable>
            <Pressable style={styles.memoryPrimaryAction} onPress={save}>
              <Text style={styles.memoryPrimaryText}>Save profile</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <View style={styles.profileSummaryGrid}>
            <ProfileSummary label="Goal" value={titleCase(profile.goal)} />
            <ProfileSummary label="Body" value={`${profile.weightKg ?? "-"}kg · ${profile.heightCm ?? "-"}cm`} />
            <ProfileSummary label="Training" value={profile.trainingSplit || "Not set"} />
          </View>
          <MacroBar label="Calories" value={profile.targets.calories} target={profile.targets.calories} color="#111111" />
          <MacroBar label="Protein" value={profile.targets.protein} target={profile.targets.protein} color={colors.protein} />
          <MacroBar label="Carbs" value={profile.targets.carbs} target={profile.targets.carbs} color={colors.carbs} />
          <MacroBar label="Fat" value={profile.targets.fat} target={profile.targets.fat} color={colors.fat} />
          <Text style={styles.bodyMuted} numberOfLines={2}>
            Usual foods: {profile.usualFoods || "Not set"} · Supplements: {profile.supplements || "None"}
          </Text>
        </>
      )}
    </View>
  );
}

function ProfileSummary({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.profileSummaryItem}>
      <Text style={styles.debugKey}>{label}</Text>
      <Text style={styles.bodyStrong} numberOfLines={2}>{value}</Text>
    </View>
  );
}

function ConfirmationSheet(props: {
  composerText: string;
  result: AtlasParsedResult;
  onAnswerClarification: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onSave: () => void;
  onSetComposerText: (value: string) => void;
}) {
  return (
    <View style={styles.confirmSheet}>
      <ConfirmationCard {...props} />
    </View>
  );
}

function ConfirmationCard({
  composerText,
  result,
  onAnswerClarification,
  onCancel,
  onRetry,
  onSave,
  onSetComposerText
}: {
  composerText: string;
  result: AtlasParsedResult;
  onAnswerClarification: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onSave: () => void;
  onSetComposerText: (value: string) => void;
}) {
  return (
    <View style={styles.confirmCard}>
      <View style={styles.confirmTop}>
        <Text style={styles.confirmTitle}>{result.clarificationNeeded ? "Atlas needs one detail" : "Review before saving"}</Text>
        <Text style={styles.confidence}>{Math.round(result.confidence * 100)}%</Text>
      </View>
      <Text style={styles.confirmTranscript}>{result.rawInput}</Text>
      {result.usedMemory.length ? <Text style={styles.memoryUsed}>Used memory: {formatUsedMemory(result)}</Text> : null}
      {result.meal ? <MealSummary meal={result.meal} usedMemoryDetails={result.usedMemoryDetails ?? []} /> : null}
      {result.workout ? <WorkoutSummary workout={result.workout} /> : null}
      {result.clarificationNeeded ? (
        <>
          <Text style={styles.clarification}>{result.clarificationQuestion}</Text>
          <TextInput
            placeholder="Answer Atlas..."
            placeholderTextColor={colors.textSubtle}
            value={composerText}
            onChangeText={onSetComposerText}
            style={styles.inlineInput}
          />
          <View style={styles.confirmActions}>
            <Pressable style={styles.secondaryAction} onPress={onRetry}>
              <Text style={styles.secondaryActionText}>Edit</Text>
            </Pressable>
            <Pressable style={styles.primaryAction} onPress={onAnswerClarification}>
              <Text style={styles.primaryActionText}>Send detail</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <View style={styles.confirmActions}>
          <Pressable style={styles.secondaryAction} onPress={onRetry}>
            <Text style={styles.secondaryActionText}>Edit</Text>
          </Pressable>
          <Pressable style={styles.secondaryAction} onPress={onCancel}>
            <Text style={styles.secondaryActionText}>Retry</Text>
          </Pressable>
          <Pressable style={styles.primaryAction} onPress={onSave}>
            <Text style={styles.primaryActionText}>Save</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Composer({
  busy,
  pendingLabelImageUri,
  recording,
  value,
  onChange,
  onOpenSheet,
  onStartVoice,
  onStopVoice,
  onSubmit
}: {
  busy: boolean;
  pendingLabelImageUri?: string;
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
    <View>
      {pendingLabelImageUri ? <Text style={styles.manualHint}>Type label details to save this upload as Atlas memory.</Text> : null}
      <View style={styles.composer}>
        <Pressable style={styles.plusButton} onPress={onOpenSheet}>
          <Plus size={30} color={colors.text} strokeWidth={2} />
        </Pressable>
        <TextInput
          editable={!busy}
          placeholder={pendingLabelImageUri ? "Product, serving, calories, protein, carbs, fat" : "Ask Atlas or log naturally"}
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
    </View>
  );
}

function ActionSheet({
  open,
  onClose,
  onSpeak,
  onTakeFood,
  onTakeLabel,
  onText,
  onUploadFood,
  onUploadLabel
}: {
  open: boolean;
  onClose: () => void;
  onSpeak: () => void;
  onTakeFood: () => void;
  onTakeLabel: () => void;
  onText: () => void;
  onUploadFood: () => void;
  onUploadLabel: () => void;
}) {
  return (
    <Modal animationType="slide" transparent visible={open} onRequestClose={onClose}>
      <Pressable style={styles.sheetBackdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(event) => event.stopPropagation()}>
          <Text style={styles.sheetTitle}>Add to Atlas</Text>
          <SheetAction icon={<Mic size={22} color={colors.text} />} label="Speak to Atlas" onPress={onSpeak} />
          <SheetAction icon={<Utensils size={22} color={colors.text} />} label="Type to Atlas" onPress={onText} />
          <SheetAction icon={<Camera size={22} color={colors.text} />} label="Take nutrition label photo" onPress={onTakeLabel} />
          <SheetAction icon={<Barcode size={22} color={colors.text} />} label="Upload nutrition label" onPress={onUploadLabel} />
          <SheetAction icon={<Camera size={22} color={colors.text} />} label="Take food/package photo" onPress={onTakeFood} />
          <SheetAction icon={<ImageIcon size={22} color={colors.text} />} label="Upload food/package photo" onPress={onUploadFood} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Header({ selectedDate, title }: { selectedDate: string; title: string }) {
  return (
    <View style={styles.header}>
      <Text style={styles.dateText}>{formatHeaderDate(selectedDate)}</Text>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

function DateStrip({
  activityDates,
  selectedDate,
  onSelect
}: {
  activityDates?: Set<string>;
  selectedDate: string;
  onSelect: (date: string) => void;
}) {
  const dates = weekDates(selectedDate);
  return (
    <View style={styles.dateStripShell}>
      <Pressable style={styles.weekButton} onPress={() => onSelect(shiftISODate(selectedDate, -7))}>
        <ChevronLeft size={18} color={colors.text} strokeWidth={2.4} />
      </Pressable>
      <View style={styles.dateStrip}>
        {dates.map((date) => {
          const active = date.iso === selectedDate;
          const today = date.iso === todayISODate();
          return (
            <Pressable key={date.iso} style={styles.dateItem} onPress={() => onSelect(date.iso)}>
              <Text style={[styles.dateDay, active && styles.dateDayActive]}>{date.day}</Text>
              <View style={[styles.dateCircle, today && styles.dateCircleToday, active && styles.dateCircleActive]}>
                <Text style={[styles.dateNumber, active && styles.dateNumberActive]}>{date.number}</Text>
              </View>
              <View style={[styles.dateActivityDot, activityDates?.has(date.iso) && styles.dateActivityDotActive]} />
            </Pressable>
          );
        })}
      </View>
      <Pressable style={styles.weekButton} onPress={() => onSelect(shiftISODate(selectedDate, 7))}>
        <ChevronRight size={18} color={colors.text} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

function CircularProgressRing({
  children,
  color,
  progress,
  size,
  strokeWidth,
  trackColor = "#eef1f5"
}: {
  children?: ReactNode;
  color: string;
  progress: number;
  size: number;
  strokeWidth: number;
  trackColor?: string;
}) {
  const clamped = clampProgress(progress);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          rotation="-90"
          originX={size / 2}
          originY={size / 2}
        />
      </Svg>
      <View style={styles.ringContent}>
        {children}
      </View>
    </View>
  );
}

function CalorieRingCard({ consumed, remaining, target }: { consumed: number; remaining: number; target: number }) {
  const over = Math.max(0, consumed - target);
  return (
    <View style={styles.calorieRingCard}>
      <View style={styles.calorieRingTextBlock}>
        <Text style={styles.calorieRingValue} numberOfLines={1} adjustsFontSizeToFit>
          {Math.max(0, Math.round(remaining))}
        </Text>
        <Text style={styles.calorieRingLabel}>Calories left</Text>
        <Text style={styles.calorieRingMeta}>
          {Math.round(consumed).toLocaleString()} / {Math.round(target).toLocaleString()} consumed
        </Text>
        {over > 0 ? <Text style={styles.overTargetText}>{Math.round(over)} over target</Text> : null}
      </View>
      <CircularProgressRing color={colors.text} progress={macroProgress(consumed, target)} size={104} strokeWidth={12}>
        <Text style={styles.calorieRingPercent}>{Math.round(macroProgress(consumed, target) * 100)}%</Text>
      </CircularProgressRing>
    </View>
  );
}

function MacroRingGrid({ remaining, targets, totals }: { remaining: MacroTotals; targets: MacroTotals; totals: MacroTotals }) {
  return (
    <View style={styles.macroRingGrid}>
      <MacroRingCard color={colors.protein} label="Protein" remaining={remaining.protein} target={targets.protein} value={totals.protein} />
      <MacroRingCard color={colors.carbs} label="Carbs" remaining={remaining.carbs} target={targets.carbs} value={totals.carbs} />
      <MacroRingCard color={colors.fat} label="Fat" remaining={remaining.fat} target={targets.fat} value={totals.fat} />
    </View>
  );
}

function MacroRingCard({ color, label, remaining, target, value }: { color: string; label: string; remaining: number; target: number; value: number }) {
  const left = Math.max(0, Math.round(remaining));
  const over = Math.max(0, Math.round(value - target));
  return (
    <View style={styles.macroRingCard}>
      <CircularProgressRing color={color} progress={macroProgress(value, target)} size={70} strokeWidth={8}>
        <View style={[styles.macroRingDot, { backgroundColor: color }]} />
      </CircularProgressRing>
      <Text style={styles.macroRingLabel}>{label}</Text>
      <Text style={styles.macroRingConsumed} numberOfLines={1} adjustsFontSizeToFit>
        {Math.round(value)} / {Math.round(target)}g
      </Text>
      <Text style={styles.macroRingLeft}>{over > 0 ? `${over}g over` : `${left}g left`}</Text>
    </View>
  );
}

function MacroMini({ color, label, target, value }: { color: string; label: string; target: number; value: number }) {
  return (
    <View style={styles.macroMini}>
      <Text style={styles.macroValue}>{Math.round(value)}g</Text>
      <Text style={styles.macroLabel}>{label} left</Text>
      <View style={styles.macroRing}>
        <View style={[styles.macroDot, { backgroundColor: color }]} />
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.max(4, Math.min(100, (value / target) * 100))}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

function MacroBar({ color, label, target, value }: { color: string; label: string; target: number; value: number }) {
  return (
    <View style={styles.macroBarBlock}>
      <View style={styles.macroBarTop}>
        <Text style={styles.bodyStrong}>{label}</Text>
        <Text style={styles.body}>{Math.round(value)} / {Math.round(target)}</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.max(3, Math.min(100, (value / target) * 100))}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

function NutritionMacroCard({
  color,
  label,
  remaining,
  target,
  value
}: {
  color: string;
  label: string;
  remaining: number;
  target: number;
  value: number;
}) {
  return (
    <View style={styles.nutritionMacroCard}>
      <View style={[styles.macroDotSmall, { backgroundColor: color }]} />
      <Text style={styles.nutritionMacroValue} numberOfLines={1} adjustsFontSizeToFit>
        {Math.round(remaining)}g
      </Text>
      <Text style={styles.nutritionMacroLabel}>{label} left</Text>
      <MacroBar color={color} label="Consumed" value={value} target={target} />
    </View>
  );
}

function MealSummary({ meal, usedMemoryDetails = [] }: { meal: ParsedMeal; usedMemoryDetails?: AtlasParsedResult["usedMemoryDetails"] }) {
  return (
    <View style={styles.summaryBlock}>
      <Text style={styles.summaryTitle}>{Math.round(meal.calories)} cal meal</Text>
      <Text style={styles.body}>{Math.round(meal.protein)}g protein · {Math.round(meal.carbs)}g carbs · {Math.round(meal.fat)}g fat</Text>
      {meal.foods.slice(0, 3).map((food) => (
        <View key={`${food.name}-${food.quantity}`} style={styles.mealSourceRow}>
          <Text style={styles.bodyMuted}>
            {food.name} · {food.quantity ?? "serving"}
          </Text>
          <Text style={styles.memorySourceTag}>{foodUsesMemory(food.name, usedMemoryDetails) ? "Memory" : "Estimate"}</Text>
        </View>
      ))}
    </View>
  );
}

function WorkoutSummary({ workout }: { workout: ParsedWorkout }) {
  return (
    <View style={styles.summaryBlock}>
      {workout.exercises.map((exercise) => {
        const sets = safeWorkoutSets(exercise);
        return (
          <Text key={exercise.name} style={styles.body}>
            {exercise.name} · {sets.length} set{sets.length === 1 ? "" : "s"}
          </Text>
        );
      })}
    </View>
  );
}

function MealLogCard({ meal, rawInput }: { meal: ParsedMeal; rawInput: string }) {
  return (
    <View style={styles.logCard}>
      <Text style={styles.logTitle}>{Math.round(meal.calories)} kcal meal</Text>
      <Text style={styles.bodyMuted}>{rawInput}</Text>
      <Text style={styles.body}>{Math.round(meal.protein)}g protein · {Math.round(meal.carbs)}g carbs · {Math.round(meal.fat)}g fat</Text>
    </View>
  );
}

function CompactMealLogCard({
  log,
  onDelete,
  onEdit
}: {
  log: PrototypeMealLog;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const meal = log.parsed;
  const title = meal.foods[0]?.name?.trim() ? titleCase(meal.foods[0].name) : "Meal";
  return (
    <View style={styles.compactMealCard}>
      <View style={styles.compactMealTop}>
        <View style={styles.memoryTitleBlock}>
          <Text style={styles.compactMealTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.bodyMuted} numberOfLines={2}>
            {log.rawInput}
          </Text>
        </View>
        <View style={styles.mealCardActions}>
          <Text style={styles.caloriePill}>{Math.round(meal.calories)} cal</Text>
          <Pressable style={styles.smallIconButton} onPress={onEdit}>
            <Pencil size={15} color={colors.text} strokeWidth={2.5} />
          </Pressable>
          <Pressable style={styles.smallIconButton} onPress={onDelete}>
            <Trash2 size={15} color="#c21f32" strokeWidth={2.5} />
          </Pressable>
        </View>
      </View>
      <View style={styles.mealMacroChipRow}>
        <Text style={styles.mealMacroChip}>{Math.round(meal.protein)}g protein</Text>
        <Text style={styles.mealMacroChip}>{Math.round(meal.carbs)}g carbs</Text>
        <Text style={styles.mealMacroChip}>{Math.round(meal.fat)}g fat</Text>
      </View>
    </View>
  );
}

function NutritionMemoryEntryCard({ foodCount, labelCount, onPress }: { foodCount: number; labelCount: number; onPress: () => void }) {
  return (
    <Pressable style={styles.memoryEntryCard} onPress={onPress}>
      <View>
        <Text style={styles.sectionTitle}>Food Memory</Text>
        <Text style={styles.bodyMuted}>{foodCount} foods · {labelCount} labels</Text>
      </View>
      <Text style={styles.manageText}>Manage</Text>
    </Pressable>
  );
}

function NutritionMemoryModal({
  foodMemories,
  labels,
  visible,
  onClose,
  onAddAlias,
  onDelete,
  onRemoveAlias,
  onUpdate
}: {
  foodMemories: FoodMemory[];
  labels: NutritionLabelMemory[];
  visible: boolean;
  onClose: () => void;
  onAddAlias: (id: string, alias: string) => void;
  onDelete: (id: string, name: string) => void;
  onRemoveAlias: (id: string, alias: string) => void;
  onUpdate: (id: string, patch: MemoryEditorPatch) => void;
}) {
  const [query, setQuery] = useState("");
  const filteredLabels = searchFoodMemories(query, labels) as NutritionLabelMemory[];
  const filteredFoods = searchFoodMemories(query, foodMemories);

  return (
    <Modal animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={styles.memoryModalRoot}>
        <View style={styles.memoryModalHeader}>
          <View>
            <Text style={styles.dateText}>ATLAS MEMORY</Text>
            <Text style={styles.title}>Food Memory</Text>
          </View>
          <Pressable style={styles.modalCloseButton} onPress={onClose}>
            <X size={22} color={colors.text} strokeWidth={2.4} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.memoryModalContent}>
          <View style={styles.memorySearchBox}>
            <TextInput
              placeholder="Search foods, aliases, labels..."
              placeholderTextColor={colors.textSubtle}
              value={query}
              onChangeText={setQuery}
              style={styles.memorySearchInput}
            />
          </View>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Uploaded Labels</Text>
            <Text style={styles.sectionMeta}>{filteredLabels.length} saved</Text>
          </View>
          {filteredLabels.length ? (
            filteredLabels.map((label) => (
              <MemoryCard
                key={label.id}
                brand={label.brand}
                memory={label}
                sourceLabel="Label"
                onAddAlias={onAddAlias}
                onDelete={onDelete}
                onRemoveAlias={onRemoveAlias}
                onUpdate={onUpdate}
              />
            ))
          ) : (
            <EmptyState text="Upload a nutrition label or package photo to build Atlas memory." />
          )}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Food Memories</Text>
            <Text style={styles.sectionMeta}>{filteredFoods.length} foods</Text>
          </View>
          {filteredFoods.length ? (
            filteredFoods.map((memory) => (
              <MemoryCard
                key={memory.id}
                memory={memory}
                sourceLabel={memory.source === "manual" ? "Manual" : "Learned"}
                onAddAlias={onAddAlias}
                onDelete={onDelete}
                onRemoveAlias={onRemoveAlias}
                onUpdate={onUpdate}
              />
            ))
          ) : (
            <EmptyState text="Confirmed meals and uploaded labels will become reusable food memories." />
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

function MealEditModal({
  log,
  visible,
  onClose,
  onDelete,
  onSave
}: {
  log: PrototypeMealLog | null;
  visible: boolean;
  onClose: () => void;
  onDelete: (log: PrototypeMealLog) => void;
  onSave: (id: string, draft: MealEditorDraft) => void;
}) {
  const [draft, setDraft] = useState<MealEditorDraft>(() => mealEditorDraft(log));

  useEffect(() => {
    setDraft(mealEditorDraft(log));
  }, [log]);

  if (!log) return null;

  const updateFood = (foodIndex: number, patch: Partial<ParsedMeal["foods"][number]>) => {
    setDraft((current) => ({
      ...current,
      parsed: {
        ...current.parsed,
        foods: current.parsed.foods.map((food, index) => (index === foodIndex ? { ...food, ...patch } : food))
      }
    }));
  };

  const addFood = () => {
    setDraft((current) => ({
      ...current,
      parsed: {
        ...current.parsed,
        foods: [
          ...current.parsed.foods,
          { name: "New food", quantity: "serving", calories: 0, protein: 0, carbs: 0, fat: 0, confidence: 0.8 }
        ]
      }
    }));
  };

  const removeFood = (foodIndex: number) => {
    setDraft((current) => ({
      ...current,
      parsed: {
        ...current.parsed,
        foods: current.parsed.foods.filter((_, index) => index !== foodIndex)
      }
    }));
  };

  return (
    <Modal animationType="slide" visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.memoryModalRoot} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.memoryModalHeader}>
          <View style={styles.memoryTitleBlock}>
            <Text style={styles.dateText}>MEAL LOG</Text>
            <Text style={styles.title}>Edit Meal</Text>
            <Text style={styles.bodyMuted}>{formatHeaderDate(log.logDate)} · {formatTime(log.createdAt)}</Text>
          </View>
          <Pressable style={styles.modalCloseButton} onPress={onClose}>
            <X size={22} color={colors.text} strokeWidth={2.4} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.memoryModalContent} keyboardShouldPersistTaps="handled">
          <View style={styles.memoryCard}>
            <MemoryEditField
              label="What you said"
              value={draft.rawInput}
              onChange={(value) => setDraft((current) => ({ ...current, rawInput: value }))}
            />
            <MemoryEditField
              label="Coach note"
              value={draft.coachReply}
              onChange={(value) => setDraft((current) => ({ ...current, coachReply: value }))}
            />
          </View>

          {draft.parsed.foods.map((food, foodIndex) => (
            <View key={`meal-edit-${foodIndex}`} style={styles.workoutEditExerciseCard}>
              <View style={styles.memoryCardTop}>
                <View style={styles.memoryTitleBlock}>
                  <MemoryEditField
                    label="Food"
                    value={food.name}
                    onChange={(value) => updateFood(foodIndex, { name: value })}
                  />
                </View>
                <Pressable style={styles.iconDangerButton} onPress={() => removeFood(foodIndex)}>
                  <Trash2 size={16} color="#c21f32" strokeWidth={2.7} />
                </Pressable>
              </View>
              <MemoryEditField
                label="Quantity"
                value={food.quantity ?? ""}
                onChange={(value) => updateFood(foodIndex, { quantity: value })}
              />
              <View style={styles.mealEditMacroGrid}>
                <MemoryEditField
                  keyboardType="numeric"
                  label="Calories"
                  value={draftNumber(food.calories)}
                  onChange={(value) => updateFood(foodIndex, { calories: numberFromDraft(value) })}
                />
                <MemoryEditField
                  keyboardType="numeric"
                  label="Protein"
                  value={draftNumber(food.protein)}
                  onChange={(value) => updateFood(foodIndex, { protein: numberFromDraft(value) })}
                />
                <MemoryEditField
                  keyboardType="numeric"
                  label="Carbs"
                  value={draftNumber(food.carbs)}
                  onChange={(value) => updateFood(foodIndex, { carbs: numberFromDraft(value) })}
                />
                <MemoryEditField
                  keyboardType="numeric"
                  label="Fat"
                  value={draftNumber(food.fat)}
                  onChange={(value) => updateFood(foodIndex, { fat: numberFromDraft(value) })}
                />
              </View>
            </View>
          ))}

          <Pressable style={styles.memorySecondaryAction} onPress={addFood}>
            <Text style={styles.memoryActionText}>Add food</Text>
          </Pressable>

          <View style={styles.memoryCard}>
            <Text style={styles.memoryFieldLabel}>Updated total</Text>
            <Text style={styles.compactMealTitle}>
              {Math.round(sanitizeMealDraft(draft.parsed).calories)} cal
            </Text>
            <Text style={styles.bodyMuted}>
              {Math.round(sanitizeMealDraft(draft.parsed).protein)}g protein · {Math.round(sanitizeMealDraft(draft.parsed).carbs)}g carbs · {Math.round(sanitizeMealDraft(draft.parsed).fat)}g fat
            </Text>
          </View>

          <View style={styles.memoryActions}>
            <Pressable style={styles.memoryDangerAction} onPress={() => onDelete(log)}>
              <Text style={styles.memoryDangerText}>Delete meal</Text>
            </Pressable>
            <Pressable style={styles.memoryPrimaryAction} onPress={() => onSave(log.id, draft)}>
              <Text style={styles.memoryPrimaryText}>Save meal</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function WorkoutEditModal({
  log,
  visible,
  onClose,
  onDelete,
  onSave
}: {
  log: PrototypeWorkoutLog | null;
  visible: boolean;
  onClose: () => void;
  onDelete: (log: PrototypeWorkoutLog) => void;
  onSave: (id: string, draft: WorkoutEditorDraft) => void;
}) {
  const [draft, setDraft] = useState<WorkoutEditorDraft>(() => workoutEditorDraft(log));

  useEffect(() => {
    setDraft(workoutEditorDraft(log));
  }, [log]);

  if (!log) return null;

  const updateExercise = (exerciseIndex: number, patch: Partial<ParsedWorkout["exercises"][number]>) => {
    setDraft((current) => ({
      ...current,
      parsed: {
        ...current.parsed,
        exercises: current.parsed.exercises.map((exercise, index) =>
          index === exerciseIndex ? { ...exercise, ...patch } : exercise
        )
      }
    }));
  };

  const updateSet = (
    exerciseIndex: number,
    setIndex: number,
    patch: Partial<ParsedWorkout["exercises"][number]["sets"][number]>
  ) => {
    setDraft((current) => ({
      ...current,
      parsed: {
        ...current.parsed,
        exercises: current.parsed.exercises.map((exercise, index) => {
          if (index !== exerciseIndex) return exercise;
          const sets = safeWorkoutSets(exercise);
          return {
            ...exercise,
            sets: sets.map((set, innerIndex) => (innerIndex === setIndex ? { ...set, ...patch } : set))
          };
        })
      }
    }));
  };

  const addSet = (exerciseIndex: number) => {
    setDraft((current) => ({
      ...current,
      parsed: {
        ...current.parsed,
        exercises: current.parsed.exercises.map((exercise, index) =>
          index === exerciseIndex ? { ...exercise, sets: [...safeWorkoutSets(exercise), { completed: true }] } : exercise
        )
      }
    }));
  };

  const removeSet = (exerciseIndex: number, setIndex: number) => {
    setDraft((current) => ({
      ...current,
      parsed: {
        ...current.parsed,
        exercises: current.parsed.exercises.map((exercise, index) =>
          index === exerciseIndex ? { ...exercise, sets: safeWorkoutSets(exercise).filter((_, innerIndex) => innerIndex !== setIndex) } : exercise
        )
      }
    }));
  };

  const addExercise = () => {
    setDraft((current) => ({
      ...current,
      parsed: {
        ...current.parsed,
        exercises: [
          ...current.parsed.exercises,
          { name: "New exercise", normalizedName: "new exercise", matchSource: "manual", sets: [{ completed: true }] }
        ]
      }
    }));
  };

  const removeExercise = (exerciseIndex: number) => {
    setDraft((current) => ({
      ...current,
      parsed: {
        ...current.parsed,
        exercises: current.parsed.exercises.filter((_, index) => index !== exerciseIndex)
      }
    }));
  };

  return (
    <Modal animationType="slide" visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.memoryModalRoot} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.memoryModalHeader}>
          <View style={styles.memoryTitleBlock}>
            <Text style={styles.dateText}>WORKOUT LOG</Text>
            <Text style={styles.title}>Edit Workout</Text>
            <Text style={styles.bodyMuted}>{sessionTitle(log.logDate)} · {formatTime(log.createdAt)}</Text>
          </View>
          <Pressable style={styles.modalCloseButton} onPress={onClose}>
            <X size={22} color={colors.text} strokeWidth={2.4} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.memoryModalContent} keyboardShouldPersistTaps="handled">
          <View style={styles.memoryCard}>
            <MemoryEditField
              label="What you said"
              value={draft.rawInput}
              onChange={(value) => setDraft((current) => ({ ...current, rawInput: value }))}
            />
            <MemoryEditField
              label="Coach note"
              value={draft.coachReply}
              onChange={(value) => setDraft((current) => ({ ...current, coachReply: value }))}
            />
          </View>

          {draft.parsed.exercises.map((exercise, exerciseIndex) => (
            <View key={`workout-edit-${exerciseIndex}`} style={styles.workoutEditExerciseCard}>
              <View style={styles.memoryCardTop}>
                <View style={styles.memoryTitleBlock}>
                  <MemoryEditField
                    label="Exercise"
                    value={titleCase(exercise.normalizedName ?? exercise.name)}
                    onChange={(value) => updateExercise(exerciseIndex, {
                      name: value,
                      normalizedName: value.toLowerCase(),
                      matchSource: exercise.matchSource ?? "manual"
                    })}
                  />
                </View>
                <Pressable style={styles.iconDangerButton} onPress={() => removeExercise(exerciseIndex)}>
                  <Trash2 size={16} color="#c21f32" strokeWidth={2.7} />
                </Pressable>
              </View>
              <MemoryEditField
                label="Exercise notes"
                value={exercise.notes ?? ""}
                onChange={(value) => updateExercise(exerciseIndex, { notes: value })}
              />
              <View style={styles.workoutEditSetHeader}>
                <Text style={styles.tableHead}>Set</Text>
                <Text style={styles.tableHead}>kg</Text>
                <Text style={styles.tableHead}>Reps</Text>
                <Text style={styles.tableHead}>Min</Text>
                <Text style={styles.tableHead}>Done</Text>
              </View>
              {exercise.sets.map((set, setIndex) => (
                <View key={`workout-edit-${exerciseIndex}-${setIndex}`} style={styles.workoutEditSetRow}>
                  <Text style={styles.tableCell}>{setIndex + 1}</Text>
                  <TextInput
                    keyboardType="numeric"
                    onChangeText={(value) => updateSet(exerciseIndex, setIndex, { weightKg: optionalNumberFromDraft(value) })}
                    placeholder="-"
                    placeholderTextColor={colors.textSubtle}
                    style={styles.workoutSetInput}
                    value={draftNumber(set.weightKg)}
                  />
                  <TextInput
                    keyboardType="numeric"
                    onChangeText={(value) => updateSet(exerciseIndex, setIndex, { reps: optionalNumberFromDraft(value) })}
                    placeholder="-"
                    placeholderTextColor={colors.textSubtle}
                    style={styles.workoutSetInput}
                    value={draftNumber(set.reps)}
                  />
                  <TextInput
                    keyboardType="numeric"
                    onChangeText={(value) => updateSet(exerciseIndex, setIndex, { durationMinutes: optionalNumberFromDraft(value) })}
                    placeholder="-"
                    placeholderTextColor={colors.textSubtle}
                    style={styles.workoutSetInput}
                    value={draftNumber(set.durationMinutes)}
                  />
                  <Pressable
                    style={[styles.workoutDoneToggle, set.completed === false && styles.workoutDoneToggleOff]}
                    onPress={() => updateSet(exerciseIndex, setIndex, { completed: set.completed === false })}
                  >
                    <Text style={[styles.workoutDoneText, set.completed === false && styles.workoutDoneTextOff]}>
                      {set.completed === false ? "-" : "✓"}
                    </Text>
                  </Pressable>
                  <Pressable style={styles.workoutRemoveSet} onPress={() => removeSet(exerciseIndex, setIndex)}>
                    <X size={14} color={colors.textMuted} strokeWidth={2.6} />
                  </Pressable>
                </View>
              ))}
              <Pressable style={styles.memorySecondaryAction} onPress={() => addSet(exerciseIndex)}>
                <Text style={styles.memoryActionText}>Add set</Text>
              </Pressable>
            </View>
          ))}

          <Pressable style={styles.memorySecondaryAction} onPress={addExercise}>
            <Text style={styles.memoryActionText}>Add exercise</Text>
          </Pressable>

          <View style={styles.memoryActions}>
            <Pressable style={styles.memoryDangerAction} onPress={() => onDelete(log)}>
              <Text style={styles.memoryDangerText}>Delete workout</Text>
            </Pressable>
            <Pressable style={styles.memoryPrimaryAction} onPress={() => onSave(log.id, draft)}>
              <Text style={styles.memoryPrimaryText}>Save workout</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function WorkoutSessionCard({
  log,
  onDelete,
  onEdit,
  state
}: {
  log: PrototypeWorkoutLog;
  onDelete: () => void;
  onEdit: () => void;
  state: AtlasPrototypeState;
}) {
  const workout = log.parsed;
  const volume = workoutVolumeKg(workout);
  const setCount = workoutSetCount(workout);
  const exerciseNames = workout.exercises.map((exercise) => exercise.normalizedName ?? exercise.name);

  return (
    <View style={styles.workoutSessionCard}>
      <View style={styles.memoryCardTop}>
        <View style={styles.memoryTitleBlock}>
          <Text style={styles.logTitle}>{sessionTitle(log.logDate)}</Text>
          <Text style={styles.bodyMuted}>{log.source === "voice" ? "Voice log" : "Text log"} · {formatTime(log.createdAt)}</Text>
        </View>
        <View style={styles.cardIconActions}>
          <Text style={styles.memoryChip}>{setCount} sets</Text>
          <Pressable accessibilityLabel="Edit workout" style={styles.iconActionButton} onPress={onEdit}>
            <Pencil size={16} color={colors.text} strokeWidth={2.7} />
          </Pressable>
          <Pressable accessibilityLabel="Delete workout" style={styles.iconDangerButton} onPress={onDelete}>
            <Trash2 size={16} color="#c21f32" strokeWidth={2.7} />
          </Pressable>
        </View>
      </View>
      <View style={styles.exerciseChipRow}>
        {exerciseNames.map((name) => (
          <Text key={`${log.id}-${name}`} style={styles.exerciseChip}>{titleCase(name)}</Text>
        ))}
      </View>
      <View style={styles.sessionStatsRow}>
        <WorkoutStat label="Volume" value={`${formatNumber(volume)} kg`} />
        <WorkoutStat label="Exercises" value={workout.exercises.length} />
      </View>
      {workout.exercises.map((exercise, index) => (
        <ExerciseTable
          key={`${log.id}-${exercise.name}-${index}`}
          exercise={exercise}
          previous={previousExercisePerformance(state, exercise, log.id, log.createdAt)?.topSet}
        />
      ))}
      {log.coachReply ? <Text style={styles.bodyMuted}>{log.coachReply}</Text> : null}
    </View>
  );
}

function ExerciseTable({ exercise, previous }: { exercise: ParsedWorkout["exercises"][number]; previous?: ParsedWorkout["exercises"][number]["sets"][number] }) {
  const sets = safeWorkoutSets(exercise);
  const isDuration = sets.some((set) => set.durationMinutes && !set.reps && !set.weightKg);
  return (
    <View style={styles.exerciseTable}>
      <View style={styles.exerciseTableHeader}>
        <View>
          <Text style={styles.exerciseTitle}>{titleCase(exercise.normalizedName ?? exercise.name)}</Text>
          <Text style={styles.exerciseMeta}>
            {exercise.matchSource === "exercisedb" ? "Matched" : exercise.matchSource === "memory" ? "Memory" : "Manual"}
            {exercise.target ? ` · ${exercise.target}` : ""}
            {exercise.equipment ? ` · ${exercise.equipment}` : ""}
          </Text>
        </View>
        <Text style={styles.volumePill}>{formatNumber(workoutVolumeKg({ exercises: [exercise], confidence: 1 }))} kg</Text>
      </View>
      <View style={styles.tableRow}>
        <Text style={styles.tableHead}>Set</Text>
        <Text style={styles.tableHead}>Previous</Text>
        <Text style={styles.tableHead}>{isDuration ? "Duration" : "kg"}</Text>
        <Text style={styles.tableHead}>Reps</Text>
      </View>
      {sets.length ? (
        sets.map((set, index) => (
          <View key={`${exercise.name}-${index}`} style={styles.tableRow}>
            <Text style={styles.tableCell}>{index + 1}</Text>
            <Text style={styles.tableMuted}>{formatSet(previous)}</Text>
            <Text style={styles.tableCell}>{isDuration ? formatDuration(set.durationMinutes) : formatWeight(set.weightKg)}</Text>
            <Text style={styles.tableCell}>{set.reps ? Math.round(set.reps) : "-"}</Text>
          </View>
        ))
      ) : (
        <Text style={styles.bodyMuted}>Sets/reps missing</Text>
      )}
    </View>
  );
}

function safeWorkoutSets(exercise: ParsedWorkout["exercises"][number]) {
  return Array.isArray(exercise.sets) ? exercise.sets : [];
}

function MemoryCard({
  brand,
  memory,
  sourceLabel,
  onAddAlias,
  onDelete,
  onRemoveAlias,
  onUpdate
}: {
  brand?: string;
  memory: FoodMemory;
  sourceLabel: string;
  onAddAlias: (id: string, alias: string) => void;
  onDelete: (id: string, name: string) => void;
  onRemoveAlias: (id: string, alias: string) => void;
  onUpdate: (id: string, patch: MemoryEditorPatch) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => memoryDraft(memory, brand));
  const [aliasDraft, setAliasDraft] = useState("");

  useEffect(() => {
    setDraft(memoryDraft(memory, brand));
    setEditing(false);
    setAliasDraft("");
  }, [brand, memory.id, memory.name, memory.serving, memory.calories, memory.protein, memory.carbs, memory.fat, memory.aliases.join(",")]);

  const apply = () => {
    const name = draft.name.trim() || memory.name;
    onUpdate(memory.id, {
      name,
      brand: draft.brand.trim() || undefined,
      serving: draft.serving.trim() || undefined,
      calories: numberFromDraft(draft.calories),
      protein: numberFromDraft(draft.protein),
      carbs: numberFromDraft(draft.carbs),
      fat: numberFromDraft(draft.fat),
      aliases: [
        memory.name,
        ...splitList(draft.aliases),
        `${name} uploaded`,
        `${name} i uploaded`,
        `the ${name} i uploaded`,
        `${name} label`
      ]
    });
    setEditing(false);
  };

  return (
    <View style={styles.memoryCard}>
      <View style={styles.memoryCardTop}>
        <View style={styles.memoryTitleBlock}>
          <Text style={styles.bodyStrong}>{titleCase(memory.name)}</Text>
          <Text style={styles.bodyMuted}>
            {sourceLabel}{brand ? ` · ${brand}` : ""}{memory.serving ? ` · ${memory.serving}` : ""}
          </Text>
        </View>
        <Text style={styles.memoryChip}>{memory.source === "nutrition_label" ? "Used first" : "Memory"}</Text>
      </View>

      {editing ? (
        <View style={styles.memoryEditForm}>
          <MemoryEditField label="Name" value={draft.name} onChange={(value) => setDraft((current) => ({ ...current, name: value }))} />
          <MemoryEditField label="Brand" value={draft.brand} onChange={(value) => setDraft((current) => ({ ...current, brand: value }))} />
          <MemoryEditField label="Serving" value={draft.serving} onChange={(value) => setDraft((current) => ({ ...current, serving: value }))} />
          <View style={styles.memoryEditGrid}>
            <MemoryEditField keyboardType="numeric" label="Calories" value={draft.calories} onChange={(value) => setDraft((current) => ({ ...current, calories: value }))} />
            <MemoryEditField keyboardType="numeric" label="Protein" value={draft.protein} onChange={(value) => setDraft((current) => ({ ...current, protein: value }))} />
            <MemoryEditField keyboardType="numeric" label="Carbs" value={draft.carbs} onChange={(value) => setDraft((current) => ({ ...current, carbs: value }))} />
            <MemoryEditField keyboardType="numeric" label="Fat" value={draft.fat} onChange={(value) => setDraft((current) => ({ ...current, fat: value }))} />
          </View>
          <MemoryEditField label="Aliases" value={draft.aliases} onChange={(value) => setDraft((current) => ({ ...current, aliases: value }))} />
        </View>
      ) : (
        <>
          <View style={styles.memoryMacroRow}>
            <Text style={styles.memoryMacroText}>{Math.round(memory.calories)} cal</Text>
            <Text style={styles.memoryMacroText}>{Math.round(memory.protein)}g protein</Text>
            <Text style={styles.memoryMacroText}>{Math.round(memory.carbs)}g carbs</Text>
            <Text style={styles.memoryMacroText}>{Math.round(memory.fat)}g fat</Text>
          </View>
          <Text style={styles.memoryAliasText} numberOfLines={2}>
            Matches: {[memory.name, ...memory.aliases].slice(0, 4).map(titleCase).join(", ")}
          </Text>
          <View style={styles.aliasChipRow}>
            {memory.aliases.slice(0, 8).map((alias) => (
              <Pressable key={`${memory.id}-${alias}`} style={styles.aliasChip} onPress={() => onRemoveAlias(memory.id, alias)}>
                <Text style={styles.aliasChipText}>{titleCase(alias)} ×</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.aliasInputRow}>
            <TextInput
              placeholder="Add alias, e.g. Lidl skyr"
              placeholderTextColor={colors.textSubtle}
              value={aliasDraft}
              onChangeText={setAliasDraft}
              style={styles.aliasInput}
            />
            <Pressable
              style={styles.aliasAddButton}
              onPress={() => {
                onAddAlias(memory.id, aliasDraft);
                setAliasDraft("");
              }}
            >
              <Text style={styles.aliasAddText}>Add</Text>
            </Pressable>
          </View>
        </>
      )}

      {editing ? (
        <View style={styles.memoryActions}>
          <Pressable style={styles.memorySecondaryAction} onPress={() => {
            setDraft(memoryDraft(memory, brand));
            setEditing(false);
          }}>
            <Text style={styles.memoryActionText}>Cancel</Text>
          </Pressable>
          <Pressable style={styles.memoryPrimaryAction} onPress={apply}>
            <Text style={styles.memoryPrimaryText}>Save edits</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.memoryActions}>
          <Pressable style={styles.memorySecondaryAction} onPress={() => setEditing(true)}>
            <Text style={styles.memoryActionText}>Edit</Text>
          </Pressable>
          <Pressable style={styles.memoryDangerAction} onPress={() => onDelete(memory.id, memory.name)}>
            <Text style={styles.memoryDangerText}>Delete</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function MemoryEditField({
  keyboardType,
  label,
  value,
  onChange
}: {
  keyboardType?: "default" | "numeric";
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.memoryField}>
      <Text style={styles.memoryFieldLabel}>{label}</Text>
      <TextInput
        keyboardType={keyboardType}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.textSubtle}
        style={styles.memoryFieldInput}
        value={value}
      />
    </View>
  );
}

function memoryDraft(memory: FoodMemory, brand?: string) {
  return {
    name: titleCase(memory.name),
    brand: brand ?? "",
    serving: memory.serving ?? "",
    calories: String(Math.round(memory.calories)),
    protein: String(Math.round(memory.protein)),
    carbs: String(Math.round(memory.carbs)),
    fat: String(Math.round(memory.fat)),
    aliases: memory.aliases.join(", ")
  };
}

function profileDraft(profile: PrototypeUserProfile) {
  return {
    age: profile.age ? String(profile.age) : "",
    heightCm: profile.heightCm ? String(profile.heightCm) : "",
    weightKg: profile.weightKg ? String(profile.weightKg) : "",
    goal: profile.goal,
    activityLevel: profile.activityLevel ?? "",
    trainingExperience: profile.trainingExperience ?? "",
    trainingDays: (profile.trainingDays ?? []).join(", "),
    trainingSplit: profile.trainingSplit ?? "",
    dietaryPreferences: profile.dietaryPreferences ?? "",
    usualFoods: profile.usualFoods ?? "",
    supplements: profile.supplements ?? "",
    calories: String(Math.round(profile.targets.calories)),
    protein: String(Math.round(profile.targets.protein)),
    carbs: String(Math.round(profile.targets.carbs)),
    fat: String(Math.round(profile.targets.fat))
  };
}

function splitList(value: string) {
  return value
    .split(/[,|\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function mealEditorDraft(log: PrototypeMealLog | null): MealEditorDraft {
  if (!log) {
    return {
      rawInput: "",
      coachReply: "",
      parsed: { foods: [], calories: 0, protein: 0, carbs: 0, fat: 0, confidence: 0.8, memoryNames: [] }
    };
  }

  return {
    rawInput: log.rawInput,
    coachReply: log.coachReply,
    parsed: JSON.parse(JSON.stringify(log.parsed)) as ParsedMeal
  };
}

function sanitizeMealDraft(meal: ParsedMeal): ParsedMeal {
  const foods = meal.foods
    .map((food) => ({
      ...food,
      name: food.name.trim() || "Food",
      quantity: typeof food.quantity === "string" && food.quantity.trim() ? food.quantity.trim() : "serving",
      calories: positiveNumberOrZero(food.calories),
      protein: positiveNumberOrZero(food.protein),
      carbs: positiveNumberOrZero(food.carbs),
      fat: positiveNumberOrZero(food.fat),
      confidence: food.confidence ?? meal.confidence ?? 0.8
    }))
    .filter((food) => food.name.trim());

  const safeFoods = foods.length ? foods : [{ name: "Food", quantity: "serving", calories: 0, protein: 0, carbs: 0, fat: 0, confidence: 0.8 }];
  const totals = safeFoods.reduce(
    (acc, food) => ({
      calories: acc.calories + food.calories,
      protein: acc.protein + food.protein,
      carbs: acc.carbs + food.carbs,
      fat: acc.fat + food.fat
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  return {
    ...meal,
    ...totals,
    foods: safeFoods,
    confidence: meal.confidence ?? 0.8,
    memoryNames: Array.isArray(meal.memoryNames) ? meal.memoryNames : []
  };
}

function workoutEditorDraft(log: PrototypeWorkoutLog | null): WorkoutEditorDraft {
  if (!log) {
    return {
      rawInput: "",
      coachReply: "",
      parsed: { exercises: [], confidence: 0.8 }
    };
  }

  return {
    rawInput: log.rawInput,
    coachReply: log.coachReply,
    parsed: JSON.parse(JSON.stringify(log.parsed)) as ParsedWorkout
  };
}

function sanitizeWorkoutDraft(workout: ParsedWorkout): ParsedWorkout {
  const exercises = workout.exercises
    .map((exercise) => {
      const name = (exercise.normalizedName ?? exercise.name).trim() || "exercise";
      const sets = exercise.sets
        .map((set) => ({
          reps: positiveNumberOrUndefined(set.reps),
          weightKg: positiveNumberOrUndefined(set.weightKg),
          durationMinutes: positiveNumberOrUndefined(set.durationMinutes),
          completed: set.completed !== false
        }))
        .filter((set) => set.reps !== undefined || set.weightKg !== undefined || set.durationMinutes !== undefined || set.completed);

      return {
        ...exercise,
        name,
        normalizedName: name.toLowerCase(),
        matchSource: exercise.matchSource ?? "manual",
        notes: exercise.notes?.trim() || undefined,
        sets: sets.length ? sets : [{ completed: true }]
      };
    })
    .filter((exercise) => exercise.name.trim());

  return {
    ...workout,
    exercises: exercises.length ? exercises : [{ name: "exercise", normalizedName: "exercise", matchSource: "manual", sets: [{ completed: true }] }]
  };
}

function numberFromDraft(value: string) {
  const number = Number(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(number) ? number : 0;
}

function optionalNumberFromDraft(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const number = Number(trimmed.replace(/[^0-9.]/g, ""));
  return Number.isFinite(number) ? number : undefined;
}

function positiveNumberOrUndefined(value?: number) {
  return value && Number.isFinite(value) && value > 0 ? value : undefined;
}

function positiveNumberOrZero(value?: number) {
  return value && Number.isFinite(value) && value > 0 ? value : 0;
}

function draftNumber(value?: number) {
  return value ? String(Number.isInteger(value) ? value : Number(value.toFixed(1))) : "";
}

function mealLogTitle(log: PrototypeMealLog) {
  const foodName = log.parsed.foods[0]?.name?.trim();
  return foodName ? titleCase(foodName) : `${Math.round(log.parsed.calories)} cal meal`;
}

function titleCase(value: string) {
  return value
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function savedMemoryReply(name: string, serving?: string) {
  const displayName = titleCase(name);
  if (serving?.trim()) {
    return `${displayName} saved. I'll use ${serving.trim()} serving next time.`;
  }
  return `${displayName} saved. I'll ask for serving size when you log it.`;
}

function sessionTitle(logDate: string) {
  const date = new Date(`${logDate}T12:00:00`);
  return `${date.toLocaleDateString(undefined, { weekday: "long" })}'s session`;
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function formatShortDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatNumber(value: number) {
  return Math.round(value).toLocaleString();
}

function formatSet(set?: { reps?: number; weightKg?: number; durationMinutes?: number }) {
  if (!set) return "No previous";
  if (set.durationMinutes && !set.reps && !set.weightKg) return `${Math.round(set.durationMinutes)} min`;
  const weight = set.weightKg ? `${formatWeight(set.weightKg)} x ` : "";
  const reps = set.reps ? `${Math.round(set.reps)}` : "-";
  return `${weight}${reps}`;
}

function formatWeight(value?: number) {
  return value ? `${Number.isInteger(value) ? value : value.toFixed(1)}` : "-";
}

function formatDuration(value?: number) {
  return value ? `${Math.round(value)} min` : "-";
}

function formatUsedMemory(result: AtlasParsedResult) {
  if (!result.usedMemoryDetails?.length) return result.usedMemory.join(", ");
  return result.usedMemoryDetails
    .map((memory) => {
      const source = memory.source === "nutrition_label" ? "label" : "memory";
      const serving = memory.serving ? ` · ${memory.serving}` : "";
      return `${titleCase(memory.name)} ${source}${serving} · ${Math.round(memory.calories)} cal`;
    })
    .join(", ");
}

function foodUsesMemory(foodName: string, details: AtlasParsedResult["usedMemoryDetails"] = []) {
  const normalizedFood = foodName.toLowerCase();
  return details.some((memory) => normalizedFood.includes(memory.name.toLowerCase()) || memory.name.toLowerCase().includes(normalizedFood));
}

function EmptyState({ text }: { text: string }) {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.bodyMuted}>{text}</Text>
    </View>
  );
}

function SheetAction({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.sheetAction} onPress={onPress}>
      {icon}
      <Text style={styles.sheetActionText}>{label}</Text>
    </Pressable>
  );
}

function TabBar({ activeTab, onChange }: { activeTab: TabKey; onChange: (tab: TabKey) => void }) {
  const items: Array<{ key: TabKey; label: string; Icon: typeof Home }> = [
    { key: "home", label: "Home", Icon: Home },
    { key: "nutrition", label: "Nutrition", Icon: Apple },
    { key: "workouts", label: "Workouts", Icon: Dumbbell },
    { key: "settings", label: "Settings", Icon: Settings }
  ];
  return (
    <View style={styles.tabBar}>
      {items.map((item) => {
        const active = activeTab === item.key;
        const Icon = item.Icon;
        return (
          <Pressable key={item.key} style={styles.tabItem} onPress={() => onChange(item.key)}>
            <Icon size={23} color={active ? colors.text : colors.textSubtle} strokeWidth={active ? 2.7 : 2.1} />
            <Text style={[styles.tabLabel, active && styles.tabActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

async function setPlaybackAudioMode() {
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: false,
    playsInSilentModeIOS: true,
    shouldDuckAndroid: false,
    playThroughEarpieceAndroid: false
  });
}

async function speakCoachReply(text: string) {
  try {
    await setPlaybackAudioMode();
    const uri = await atlasAIClient.synthesizeSpeech(text);
    await new Promise<void>(async (resolve) => {
      const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true, volume: 1 });
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync();
          resolve();
        }
      });
    });
  } catch {
    await setPlaybackAudioMode();
    await new Promise<void>((resolve) => {
      Speech.stop();
      Speech.speak(text, {
        rate: 0.94,
        volume: 1,
        onDone: resolve,
        onStopped: resolve,
        onError: () => resolve()
      });
    });
  }
}

function manualNutritionLabel(input: string, imageUri: string): NutritionLabelMemory {
  const now = new Date().toISOString();
  const normalized = input.replace(/\s+/g, " ").trim();
  const name = normalized.split(/\d/)[0].replace(/[,.-]+$/g, "").trim() || "uploaded food";
  return {
    id: `label-${Date.now()}`,
    name,
    aliases: [name.toLowerCase()],
    source: "nutrition_label",
    serving: servingFrom(input),
    calories: numberNear(input, "cal") ?? 0,
    protein: numberNear(input, "protein") ?? 0,
    carbs: numberNear(input, "carb") ?? 0,
    fat: numberNear(input, "fat") ?? 0,
    imageUri,
    updatedAt: now
  };
}

function imageModeUserMessage(mode: FoodImageMode, source: "camera" | "library") {
  const verb = source === "camera" ? "Took" : "Uploaded";
  if (mode === "nutrition_label") return `${verb} a nutrition label.`;
  if (mode === "food_package") return `${verb} a food package photo.`;
  return `${verb} a food photo.`;
}

function imageAnalysisReply(analysis: FoodImageAnalysis) {
  const macroSummary = `${Math.round(analysis.calories)} calories, ${Math.round(analysis.protein)}g protein, ${Math.round(analysis.carbs)}g carbs, ${Math.round(analysis.fat)}g fat`;
  if (analysis.missingFields.length || analysis.confidence < 0.55) {
    return `I read ${analysis.name}, but it needs review before saving. I found ${macroSummary}.`;
  }
  return `I read ${analysis.name}: ${macroSummary}. Review it before saving.`;
}

function manualImageAnalysis(mode: FoodImageMode, imageUri: string): FoodImageAnalysis {
  return {
    mode,
    imageUri,
    name: "uploaded food",
    serving: "serving",
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    confidence: 0,
    aliases: [],
    missingFields: ["name", "calories", "protein", "carbs", "fat"],
    notes: "Manual fallback needed."
  };
}

function mergeManualImageDetails(analysis: FoodImageAnalysis, input: string): FoodImageAnalysis {
  const name = input.split(/\d/)[0].replace(/[,.-]+$/g, "").trim() || analysis.name;
  return {
    ...analysis,
    name,
    serving: servingFrom(input) || analysis.serving,
    calories: numberNear(input, "cal") ?? analysis.calories,
    protein: numberNear(input, "protein") ?? analysis.protein,
    carbs: numberNear(input, "carb") ?? analysis.carbs,
    fat: numberNear(input, "fat") ?? analysis.fat,
    confidence: 0.72,
    aliases: Array.from(new Set([...analysis.aliases, name.toLowerCase()])),
    missingFields: [],
    notes: "Manually edited by user."
  };
}

function servingFrom(input: string) {
  const match = input.match(/(\d+(?:\.\d+)?)\s*(g|gram|grams|ml|serving|slice|slices|cup|cups)/i);
  return match ? match[0] : "serving";
}

function numberNear(input: string, token: string) {
  const before = input.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:g|grams)?\\s*${token}`, "i"));
  const after = input.match(new RegExp(`${token}\\w*\\s*(\\d+(?:\\.\\d+)?)`, "i"));
  const value = before?.[1] ?? after?.[1];
  return value ? Number(value) : undefined;
}

function parseMemoryUpdateCommand(input: string) {
  const normalized = input.replace(/\s+/g, " ").trim();
  const match = normalized.match(/\b(?:change|rename|update)\b\s+(?:the\s+)?(?:(?:name|product name)\s+of\s+)?(.+?)\s+(?:to|as)\s+["']?([^"'.]+)["']?/i);
  if (!match?.[1] || !match[2]) return undefined;
  const matchText = cleanMemoryMatch(match[1]);
  const name = match[2].replace(/\s+(?:in|inside|for)\s+(?:my\s+|your\s+|atlas\s+)?(?:food\s+)?memor(?:y|ies).*$/i, "").trim();
  if (!matchText || !name) return undefined;
  return { matchText, name };
}

function cleanMemoryMatch(value: string) {
  return value
    .replace(/^(?:the\s+)?(?:name\s+of\s+|product\s+name\s+of\s+)/i, "")
    .replace(/\b(?:please|could you|can you)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function speak(text: string) {
  await speakCoachReply(text);
}

function normalizeMetering(metering: number | undefined) {
  if (typeof metering !== "number" || !Number.isFinite(metering)) return 0;
  const clamped = Math.max(-60, Math.min(0, metering));
  return Math.max(0, Math.min(1, (clamped + 60) / 60));
}

function modeLabel(mode: CoachMode) {
  if (mode === "listening") return "Listening";
  if (mode === "thinking") return "Thinking";
  if (mode === "confirming") return "Review with Atlas";
  if (mode === "speaking") return "Speaking";
  return "Ready when you are";
}

function lastSevenDates() {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    return {
      iso: date.toISOString().slice(0, 10),
      day: date.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 1),
      number: date.getDate()
    };
  });
}

function formatHeaderDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
}

const styles = StyleSheet.create({
  appShell: {
    flex: 1,
    backgroundColor: colors.background
  },
  screen: {
    paddingBottom: 104
  },
  homeScreen: {
    flex: 1,
    paddingBottom: 174
  },
  homeRoot: {
    flex: 1,
    justifyContent: "space-between",
    gap: 16
  },
  homeTop: {
    gap: 10
  },
  homeHeader: {
    minHeight: 84,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14
  },
  homeHeaderCopy: {
    flex: 1,
    minWidth: 0
  },
  homeDate: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0
  },
  homeTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginTop: 2
  },
  homeTitle: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: 0
  },
  homeStatusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#25c46b"
  },
  homeSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: "700",
    marginTop: 3
  },
  dailyPill: {
    width: 112,
    borderRadius: 26,
    backgroundColor: "#f4f4f4",
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "flex-end",
    shadowColor: "#000000",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 1
  },
  dailyPillValue: {
    color: colors.text,
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: 0,
    lineHeight: 30,
    maxWidth: 88
  },
  dailyPillLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase"
  },
  dailyPillSubLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 15
  },
  dailyPillMeta: {
    color: colors.textSubtle,
    fontSize: 10,
    fontWeight: "800",
    marginTop: 2
  },
  header: {
    gap: 2
  },
  dateText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: 0
  },
  dateStripShell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  dateStrip: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start"
  },
  weekButton: {
    width: 32,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#f5f5f5",
    alignItems: "center",
    justifyContent: "center"
  },
  dateItem: {
    alignItems: "center",
    gap: 3,
    width: 34
  },
  dateDay: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800"
  },
  dateDayActive: {
    color: colors.text
  },
  dateCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#cfcfcf"
  },
  dateCircleActive: {
    borderStyle: "solid",
    borderColor: colors.text,
    backgroundColor: colors.text
  },
  dateCircleToday: {
    borderStyle: "solid",
    borderColor: colors.text
  },
  dateNumber: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700"
  },
  dateNumberActive: {
    color: "#ffffff"
  },
  dateActivityDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "transparent"
  },
  dateActivityDotActive: {
    backgroundColor: colors.text
  },
  glanceRow: {
    flexDirection: "row",
    gap: 8
  },
  calorieCard: {
    flex: 1.55,
    minHeight: 110,
    borderRadius: 22,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3
  },
  metricBig: {
    color: colors.text,
    fontSize: 38,
    fontWeight: "900",
    letterSpacing: 0
  },
  metricLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600"
  },
  ringOuter: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 8,
    borderColor: "#f0f1f6",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  ringSegment: {
    position: "absolute",
    width: 70,
    height: 70,
    borderRadius: 35,
    borderRightWidth: 8,
    borderTopWidth: 8,
    borderColor: "#111111"
  },
  ringInner: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center"
  },
  ringText: {
    fontSize: 10,
    fontWeight: "900",
    color: colors.text
  },
  macroMini: {
    flex: 1,
    minHeight: 110,
    borderRadius: 18,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    gap: 5,
    shadowColor: "#000000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2
  },
  macroValue: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900"
  },
  macroLabel: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "600"
  },
  macroRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 6,
    borderColor: "#f0f1f6",
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center"
  },
  macroDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "#eeeeee",
    overflow: "hidden"
  },
  progressFill: {
    height: "100%",
    borderRadius: 3
  },
  coachArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 360
  },
  tinyMacroRow: {
    minHeight: 26,
    borderRadius: 13,
    backgroundColor: "#f5f5f5",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 7
  },
  tinyMacroText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800"
  },
  tinyMacroDivider: {
    color: colors.textSubtle,
    fontSize: 12,
    fontWeight: "900"
  },
  orbWrap: {
    width: 126,
    height: 126,
    alignItems: "center",
    justifyContent: "center"
  },
  orbGlow: {
    position: "absolute",
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: "rgba(0, 132, 255, 0.18)",
    shadowColor: "#72d6ff",
    shadowOpacity: 0.65,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 0 }
  },
  orb: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#0a84ff",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  orbListening: {
    backgroundColor: "#16b7ff"
  },
  orbSpeaking: {
    backgroundColor: "#1f7aff"
  },
  orbShine: {
    position: "absolute",
    top: 14,
    left: 18,
    width: 82,
    height: 36,
    borderRadius: 32,
    backgroundColor: "rgba(255,255,255,0.38)",
    transform: [{ rotate: "-18deg" }]
  },
  orbBars: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5
  },
  orbBar: {
    width: 5,
    borderRadius: 4,
    backgroundColor: "#ffffff"
  },
  modeText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "700"
  },
  messageStack: {
    width: "100%",
    gap: 8,
    maxHeight: 150
  },
  bubble: {
    maxWidth: "88%",
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 14,
    shadowColor: "#88baff",
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 }
  },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: "#d8e8ff"
  },
  assistantBubble: {
    alignSelf: "flex-start",
    backgroundColor: "#f3f6fb"
  },
  bubbleText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 19
  },
  composer: {
    minHeight: 62,
    borderRadius: 31,
    backgroundColor: "#f1f1f1",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8
  },
  composerDock: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 92,
    zIndex: 20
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
  plusText: {
    color: colors.text,
    fontSize: 34,
    fontWeight: "300"
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center"
  },
  iconText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "900"
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center"
  },
  sendText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  disabled: {
    opacity: 0.35
  },
  manualHint: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 6,
    paddingHorizontal: 8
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
  },
  confirmCard: {
    width: "100%",
    maxHeight: 300,
    borderRadius: 24,
    backgroundColor: "rgba(247, 250, 255, 0.96)",
    borderWidth: 1,
    borderColor: "#e3e8f2",
    padding: 14,
    gap: 8,
    shadowColor: "#86baff",
    shadowOpacity: 0.24,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 }
  },
  confirmSheet: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 164,
    zIndex: 30
  },
  confirmTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  confirmTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900"
  },
  confidence: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "900"
  },
  confirmTranscript: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 19
  },
  memoryUsed: {
    color: "#0065c8",
    fontSize: 12,
    fontWeight: "800"
  },
  summaryBlock: {
    gap: 3
  },
  mealSourceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  memorySourceTag: {
    color: "#0065c8",
    backgroundColor: "#eaf4ff",
    borderRadius: 11,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 10,
    fontWeight: "900"
  },
  summaryTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900"
  },
  clarification: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700"
  },
  inlineInput: {
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    color: colors.text
  },
  confirmActions: {
    flexDirection: "row",
    gap: 8
  },
  primaryAction: {
    flex: 1,
    minHeight: 44,
    borderRadius: 18,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center"
  },
  primaryActionText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900"
  },
  secondaryAction: {
    flex: 1,
    minHeight: 44,
    borderRadius: 18,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  secondaryActionText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900"
  },
  tabBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 84,
    backgroundColor: "rgba(255,255,255,0.98)",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    paddingTop: 9,
    paddingHorizontal: 8
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    gap: 2
  },
  tabIcon: {
    color: colors.textSubtle,
    fontSize: 21,
    fontWeight: "900"
  },
  tabLabel: {
    color: colors.textSubtle,
    fontSize: 11,
    fontWeight: "800"
  },
  tabActive: {
    color: colors.text
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.18)"
  },
  sheet: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: 34,
    gap: 10
  },
  sheetTitle: {
    color: colors.text,
    fontSize: 21,
    fontWeight: "900",
    marginBottom: 4
  },
  sheetAction: {
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: "#f2f2f2",
    justifyContent: "flex-start",
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16
  },
  sheetActionText: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800"
  },
  tabContent: {
    gap: 16
  },
  nutritionHero: {
    borderRadius: 24,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  macroGrid: {
    flexDirection: "row",
    gap: 10
  },
  calorieRingCard: {
    minHeight: 150,
    borderRadius: 26,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14
  },
  calorieRingTextBlock: {
    flex: 1,
    gap: 4
  },
  calorieRingValue: {
    color: colors.text,
    fontSize: 46,
    fontWeight: "900",
    letterSpacing: 0
  },
  calorieRingLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900"
  },
  calorieRingMeta: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "800"
  },
  calorieRingPercent: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  },
  overTargetText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "900"
  },
  ringContent: {
    alignItems: "center",
    justifyContent: "center"
  },
  macroRingGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  macroRingCard: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 96,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 12,
    alignItems: "center",
    gap: 6
  },
  macroRingDot: {
    width: 10,
    height: 10,
    borderRadius: 5
  },
  macroRingLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "900"
  },
  macroRingConsumed: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0
  },
  macroRingLeft: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "800"
  },
  workoutHero: {
    borderRadius: 24,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 14
  },
  workoutHeroValue: {
    color: colors.text,
    fontSize: 42,
    fontWeight: "900",
    letterSpacing: 0
  },
  workoutStatGrid: {
    flexDirection: "row",
    gap: 8
  },
  workoutStat: {
    flex: 1,
    minHeight: 58,
    borderRadius: 16,
    backgroundColor: "#f5f5f5",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8
  },
  workoutStatValue: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 0
  },
  workoutStatLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "800"
  },
  nutritionMacroCard: {
    flex: 1,
    minHeight: 126,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 13,
    gap: 8
  },
  macroDotSmall: {
    width: 9,
    height: 9,
    borderRadius: 5
  },
  nutritionMacroValue: {
    color: colors.text,
    fontSize: 23,
    fontWeight: "900",
    letterSpacing: 0
  },
  nutritionMacroLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800"
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900"
  },
  sectionMeta: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "800"
  },
  logCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 16,
    gap: 8
  },
  compactMealCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 14,
    gap: 10
  },
  compactMealTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12
  },
  compactMealTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  },
  caloriePill: {
    color: colors.text,
    backgroundColor: "#f4f4f4",
    borderRadius: 14,
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: "900"
  },
  mealCardActions: {
    alignItems: "flex-end",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 6,
    maxWidth: 130
  },
  smallIconButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#f4f4f4",
    alignItems: "center",
    justifyContent: "center"
  },
  mealMacroChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7
  },
  mealMacroChip: {
    color: colors.textMuted,
    backgroundColor: "#f6f6f6",
    borderRadius: 12,
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: "800"
  },
  logTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900"
  },
  workoutSessionCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 16,
    gap: 13
  },
  cardIconActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7
  },
  iconActionButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#f4f4f4",
    alignItems: "center",
    justifyContent: "center"
  },
  iconDangerButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#fff1f1",
    alignItems: "center",
    justifyContent: "center"
  },
  exerciseChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7
  },
  exerciseChip: {
    color: colors.text,
    backgroundColor: "#f3f3f3",
    borderRadius: 13,
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: "900"
  },
  sessionStatsRow: {
    flexDirection: "row",
    gap: 8
  },
  exerciseTable: {
    borderRadius: 18,
    backgroundColor: "#f8f8f8",
    padding: 12,
    gap: 8
  },
  workoutEditExerciseCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 14,
    gap: 12
  },
  mealEditMacroGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  workoutEditSetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingRight: 34
  },
  workoutEditSetRow: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 7
  },
  workoutSetInput: {
    flex: 1,
    minHeight: 40,
    borderRadius: 13,
    backgroundColor: "#f6f6f6",
    color: colors.text,
    fontSize: 14,
    fontWeight: "900",
    paddingHorizontal: 8,
    textAlign: "center"
  },
  workoutDoneToggle: {
    flex: 1,
    minHeight: 40,
    borderRadius: 13,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center"
  },
  workoutDoneToggleOff: {
    backgroundColor: "#ececec"
  },
  workoutDoneText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900"
  },
  workoutDoneTextOff: {
    color: colors.textMuted
  },
  workoutRemoveSet: {
    width: 27,
    height: 40,
    borderRadius: 13,
    backgroundColor: "#f4f4f4",
    alignItems: "center",
    justifyContent: "center"
  },
  exerciseTableHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10
  },
  exerciseTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900"
  },
  exerciseMeta: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2
  },
  volumePill: {
    color: colors.text,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: "900"
  },
  tableRow: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  tableHead: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "900"
  },
  tableCell: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: "900"
  },
  tableMuted: {
    flex: 1,
    color: colors.textSubtle,
    fontSize: 12,
    fontWeight: "800"
  },
  historyRow: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  body: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 21
  },
  bodyStrong: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900"
  },
  bodyMuted: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20
  },
  macroBarBlock: {
    gap: 7
  },
  macroBarTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  memoryCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 14,
    gap: 12
  },
  memoryEntryCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  manageText: {
    color: colors.text,
    backgroundColor: "#f3f3f3",
    borderRadius: 15,
    overflow: "hidden",
    paddingHorizontal: 13,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: "900"
  },
  memoryModalRoot: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: 58
  },
  memoryModalHeader: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between"
  },
  modalCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#f4f4f4",
    alignItems: "center",
    justifyContent: "center"
  },
  memoryModalContent: {
    paddingHorizontal: 18,
    paddingBottom: 34,
    gap: 14
  },
  memorySearchBox: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    paddingHorizontal: 14
  },
  memorySearchInput: {
    minHeight: 48,
    color: colors.text,
    fontSize: 16,
    fontWeight: "800"
  },
  memoryCardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10
  },
  memoryTitleBlock: {
    flex: 1,
    gap: 2
  },
  memoryChip: {
    color: colors.textMuted,
    backgroundColor: "#f3f3f3",
    borderRadius: 13,
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 5,
    fontSize: 11,
    fontWeight: "900"
  },
  memoryMacroRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7
  },
  memoryMacroText: {
    color: colors.text,
    backgroundColor: "#f5f5f5",
    borderRadius: 12,
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: "900"
  },
  memoryAliasText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17
  },
  aliasChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7
  },
  aliasChip: {
    borderRadius: 13,
    backgroundColor: "#eef5ff",
    paddingHorizontal: 9,
    paddingVertical: 6
  },
  aliasChipText: {
    color: "#0065c8",
    fontSize: 11,
    fontWeight: "900"
  },
  aliasInputRow: {
    flexDirection: "row",
    gap: 8
  },
  aliasInput: {
    flex: 1,
    minHeight: 42,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    paddingHorizontal: 11,
    color: colors.text,
    fontSize: 14,
    fontWeight: "800"
  },
  aliasAddButton: {
    minWidth: 64,
    minHeight: 42,
    borderRadius: 15,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center"
  },
  aliasAddText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  memoryEditForm: {
    gap: 10
  },
  memoryEditGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  memoryField: {
    flexGrow: 1,
    flexBasis: "47%",
    gap: 4
  },
  memoryFieldLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "900"
  },
  memoryFieldInput: {
    minHeight: 44,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
    paddingHorizontal: 11
  },
  memoryActions: {
    flexDirection: "row",
    gap: 8
  },
  memorySecondaryAction: {
    flex: 1,
    minHeight: 42,
    borderRadius: 16,
    backgroundColor: "#f4f4f4",
    alignItems: "center",
    justifyContent: "center"
  },
  memoryPrimaryAction: {
    flex: 1,
    minHeight: 42,
    borderRadius: 16,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center"
  },
  memoryDangerAction: {
    flex: 1,
    minHeight: 42,
    borderRadius: 16,
    backgroundColor: "#fff1f1",
    alignItems: "center",
    justifyContent: "center"
  },
  memoryActionText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "900"
  },
  memoryPrimaryText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  memoryDangerText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: "900"
  },
  emptyState: {
    borderRadius: 20,
    backgroundColor: "#f5f5f5",
    padding: 18
  },
  settingsCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: 18,
    gap: 12
  },
  profileEditForm: {
    gap: 10
  },
  profileGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  goalRow: {
    flexDirection: "row",
    gap: 8
  },
  goalPill: {
    flex: 1,
    minHeight: 42,
    borderRadius: 16,
    backgroundColor: "#f4f4f4",
    alignItems: "center",
    justifyContent: "center"
  },
  goalPillActive: {
    backgroundColor: colors.text
  },
  goalPillText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "900"
  },
  goalPillTextActive: {
    color: "#ffffff"
  },
  profileSummaryGrid: {
    flexDirection: "row",
    gap: 8
  },
  profileSummaryItem: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: "#f4f4f4",
    padding: 10,
    gap: 4
  },
  smallButton: {
    minHeight: 34,
    borderRadius: 14,
    backgroundColor: "#f2f2f2",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14
  },
  smallButtonRow: {
    flexDirection: "row",
    gap: 8
  },
  smallButtonText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "900"
  },
  debugGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  debugActionRow: {
    flexDirection: "row",
    gap: 10
  },
  secondaryDebugButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 16,
    backgroundColor: "#111111",
    alignItems: "center",
    justifyContent: "center"
  },
  secondaryDebugButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900"
  },
  debugPill: {
    borderRadius: 14,
    backgroundColor: "#f4f4f4",
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2
  },
  debugKey: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "900",
    textTransform: "uppercase"
  },
  debugValue: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "900"
  },
  debugEvent: {
    borderRadius: 14,
    backgroundColor: "#f7f7f7",
    padding: 10,
    gap: 4
  },
  debugTime: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "800"
  },
  debugMessage: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 17
  },
  dangerButton: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: "#fff2f2",
    borderWidth: 1,
    borderColor: "#ffd2d2",
    alignItems: "center",
    justifyContent: "center"
  },
  dangerButtonText: {
    color: colors.danger,
    fontSize: 16,
    fontWeight: "900"
  }
});
