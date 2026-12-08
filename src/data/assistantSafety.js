const MEDICAL_PATTERN = /\b(diagnos\w*|prescrib\w*|insulin|dosage|metformin|thyroid med\w*|eating disorder|anorexia|bulimia|purging|pregnant|pregnancy|gestational|kidney disease|renal|liver failure|chest pain|heart attack|diabetes medication|pcod medication|pcos medication)\b/i;
const EXTREME_RESTRICTION_PATTERN = /\b(starv\w*|crash diet\w*|water fast\w*|dry fast\w*|eat nothing|zero calories?|under 900|under 1000|1000\s*k?cal(?:orie)?s?\s*or less|(?:[1-9]\d{2})\s*(?:k?cal|calories?)\b(?:\s*(?:diet|plan|day|daily))?)\b/i;

export function checkAssistantSafety(message = '') {
  if (MEDICAL_PATTERN.test(message)) {
    return {
      blocked: true,
      reply:
        'I can help with general nutrition, meal planning, and calorie tracking, but I cannot give medical advice, diagnose conditions, or adjust medications/clinical diets. Please consult a qualified doctor or registered dietitian for medical nutrition guidance.',
      followUpQuestions: ['Would you like general balanced Kerala meal ideas using your saved tracking targets instead?'],
    };
  }
  if (EXTREME_RESTRICTION_PATTERN.test(message)) {
    return {
      blocked: true,
      reply:
        'I cannot build an extreme low-calorie or starvation plan. Very severe restriction can cause fatigue, muscle loss, and nutrient deficiencies. A sustainable fat-loss target stays moderately below maintenance (or consults a doctor/dietitian if a therapeutic diet is needed). Would you like a balanced, moderate-deficit Kerala meal plan instead?',
      followUpQuestions: ['Would you like a high-protein moderate-deficit meal plan based on your adult maintenance estimate?'],
    };
  }
  return { blocked: false };
}
