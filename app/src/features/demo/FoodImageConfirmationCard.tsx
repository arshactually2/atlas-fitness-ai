import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors } from "../../theme/colors";
import type { FoodImageAnalysis } from "./atlasPrototypeTypes";
import { imageAnalysisNeedsReview } from "./foodImageMemory";

type FoodImageConfirmationCardProps = {
  analysis: FoodImageAnalysis;
  onApplyEdit: (analysis: FoodImageAnalysis) => void;
  onLogMeal: () => void;
  onRetry: () => void;
  onSaveMemory: () => void;
};

export function FoodImageConfirmationCard({ analysis, onApplyEdit, onLogMeal, onRetry, onSaveMemory }: FoodImageConfirmationCardProps) {
  const needsReview = imageAnalysisNeedsReview(analysis);
  const isPreparedFood = analysis.mode === "prepared_food";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => draftFromAnalysis(analysis));

  useEffect(() => {
    setDraft(draftFromAnalysis(analysis));
    setEditing(false);
  }, [analysis.imageUri, analysis.name, analysis.serving, analysis.calories, analysis.protein, analysis.carbs, analysis.fat]);

  const applyEdit = () => {
    const nextName = draft.name.trim() || analysis.name;
    onApplyEdit({
      ...analysis,
      name: nextName,
      brand: draft.brand.trim() || undefined,
      serving: draft.serving.trim() || undefined,
      calories: numericDraft(draft.calories),
      protein: numericDraft(draft.protein),
      carbs: numericDraft(draft.carbs),
      fat: numericDraft(draft.fat),
      confidence: Math.max(analysis.confidence, 0.72),
      aliases: Array.from(new Set([
        ...analysis.aliases,
        analysis.name,
        nextName,
        `${nextName} uploaded`,
        `${nextName} i uploaded`,
        `the ${nextName} i uploaded`,
        `${nextName} label`
      ].filter(Boolean).map((value) => value.toLowerCase().trim()))),
      missingFields: [],
      notes: analysis.notes ? `${analysis.notes} Edited by user.` : "Edited by user."
    });
    setEditing(false);
  };

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.title}>{needsReview ? "Image needs review" : imageTitle(analysis.mode)}</Text>
        <Text style={styles.chip}>{needsReview ? "Needs edit" : "Ready"}</Text>
      </View>

      {editing ? (
        <View style={styles.editForm}>
          <EditField label="Name" value={draft.name} onChange={(value) => setDraft((current) => ({ ...current, name: value }))} />
          <EditField label="Brand" value={draft.brand} onChange={(value) => setDraft((current) => ({ ...current, brand: value }))} />
          <EditField label="Serving" value={draft.serving} onChange={(value) => setDraft((current) => ({ ...current, serving: value }))} />
          <View style={styles.editGrid}>
            <EditField keyboardType="numeric" label="Calories" value={draft.calories} onChange={(value) => setDraft((current) => ({ ...current, calories: value }))} />
            <EditField keyboardType="numeric" label="Protein" value={draft.protein} onChange={(value) => setDraft((current) => ({ ...current, protein: value }))} />
            <EditField keyboardType="numeric" label="Carbs" value={draft.carbs} onChange={(value) => setDraft((current) => ({ ...current, carbs: value }))} />
            <EditField keyboardType="numeric" label="Fat" value={draft.fat} onChange={(value) => setDraft((current) => ({ ...current, fat: value }))} />
          </View>
        </View>
      ) : (
        <>
          <View>
            <Text style={styles.name}>{analysis.name}</Text>
            {analysis.brand ? <Text style={styles.body}>{analysis.brand}</Text> : null}
            <Text style={styles.body}>{analysis.serving ?? (isPreparedFood ? "visible meal" : "serving")}</Text>
          </View>
          <View style={styles.macroRow}>
            <Macro label="Cal" value={Math.round(analysis.calories)} />
            <Macro label="Protein" value={`${Math.round(analysis.protein)}g`} />
            <Macro label="Carbs" value={`${Math.round(analysis.carbs)}g`} />
            <Macro label="Fat" value={`${Math.round(analysis.fat)}g`} />
          </View>
        </>
      )}

      {analysis.missingFields.length ? <Text style={styles.warning}>Missing: {analysis.missingFields.join(", ")}</Text> : null}
      {analysis.notes ? <Text style={styles.body}>{analysis.notes}</Text> : null}

      {editing ? (
        <View style={styles.actions}>
          <Pressable style={styles.secondaryAction} onPress={() => {
            setDraft(draftFromAnalysis(analysis));
            setEditing(false);
          }}>
            <Text style={styles.secondaryText}>Cancel</Text>
          </Pressable>
          <Pressable style={styles.primaryAction} onPress={applyEdit}>
            <Text style={styles.primaryText}>Apply changes</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.actions}>
          <Pressable style={styles.secondaryAction} onPress={() => setEditing(true)}>
            <Text style={styles.secondaryText}>Edit</Text>
          </Pressable>
          <Pressable style={styles.secondaryAction} onPress={onRetry}>
            <Text style={styles.secondaryText}>Retry</Text>
          </Pressable>
          {isPreparedFood ? (
            <Pressable style={styles.primaryAction} onPress={onLogMeal}>
              <Text style={styles.primaryText}>Log meal</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.primaryAction} onPress={onSaveMemory}>
              <Text style={styles.primaryText}>Save memory</Text>
            </Pressable>
          )}
        </View>
      )}

      {isPreparedFood && !editing ? (
        <Pressable style={styles.memoryAction} onPress={onSaveMemory}>
          <Text style={styles.memoryText}>Save as memory instead</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Macro({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={styles.macro}>
      <Text style={styles.macroValue}>{value}</Text>
      <Text style={styles.macroLabel}>{label}</Text>
    </View>
  );
}

function imageTitle(mode: FoodImageAnalysis["mode"]) {
  if (mode === "nutrition_label") return "Review nutrition label";
  if (mode === "food_package") return "Review food package";
  return "Review food photo";
}

function EditField({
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
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        keyboardType={keyboardType}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.textSubtle}
        style={styles.fieldInput}
        value={value}
      />
    </View>
  );
}

function draftFromAnalysis(analysis: FoodImageAnalysis) {
  return {
    name: analysis.name,
    brand: analysis.brand ?? "",
    serving: analysis.serving ?? "",
    calories: String(Math.round(analysis.calories)),
    protein: String(Math.round(analysis.protein)),
    carbs: String(Math.round(analysis.carbs)),
    fat: String(Math.round(analysis.fat))
  };
}

function numericDraft(value: string) {
  const number = Number(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(number) ? number : 0;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderWidth: 1,
    borderColor: "#e3e8f2",
    padding: 16,
    gap: 12
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  title: {
    color: colors.text,
    flex: 1,
    fontSize: 22,
    fontWeight: "900"
  },
  chip: {
    color: colors.textMuted,
    backgroundColor: "#f2f2f2",
    borderRadius: 14,
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: "900"
  },
  name: {
    color: colors.text,
    fontSize: 25,
    fontWeight: "900",
    letterSpacing: 0
  },
  body: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 21
  },
  warning: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "800"
  },
  editForm: {
    gap: 10
  },
  editGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  field: {
    flexGrow: 1,
    flexBasis: "47%",
    gap: 5
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "900"
  },
  fieldInput: {
    minHeight: 46,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
    paddingHorizontal: 12
  },
  macroRow: {
    flexDirection: "row",
    gap: 8
  },
  macro: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: "#f4f4f4",
    padding: 10
  },
  macroValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900"
  },
  macroLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "800"
  },
  actions: {
    flexDirection: "row",
    gap: 8
  },
  primaryAction: {
    flex: 1,
    minHeight: 50,
    borderRadius: 20,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center"
  },
  primaryText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900"
  },
  secondaryAction: {
    flex: 1,
    minHeight: 50,
    borderRadius: 20,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  secondaryText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900"
  },
  memoryAction: {
    minHeight: 42,
    borderRadius: 18,
    backgroundColor: "#f4f4f4",
    alignItems: "center",
    justifyContent: "center"
  },
  memoryText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900"
  }
});
