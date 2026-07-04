AI must always return structured JSON for logging.

Meal parser should extract:
- food name
- amount
- unit
- estimated calories
- protein
- carbs
- fat
- confidence
- clarification_needed

Workout parser should extract:
- exercise
- sets
- reps
- weight
- unit
- notes

If uncertain, ask one short clarification question.
Do not hallucinate exact nutrition data when confidence is low.