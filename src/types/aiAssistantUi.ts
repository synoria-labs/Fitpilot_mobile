/**
 * Generative UI contract of the AI assistant: the cards the backend can send
 * and the props each one carries, by component and version.
 *
 * Copy of fitpilot-nutrition-backend src/ai-assistant/ai-assistant.ui.ts.
 * Change it there first; a change an older app could not draw gets a new
 * version (meal_card@2), never an edit to an existing one.
 */

export type AiAssistantNutrientsV1 = {
  calories_kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
};

/** macro_rings@1: the day's plan against the professional's targets. */
export type MacroRingsPropsV1 = {
  /** YYYY-MM-DD the numbers belong to. */
  date: string;
  menu_title: string | null;
  plan: AiAssistantNutrientsV1;
  /** Nulls when the professional set no targets. */
  target: AiAssistantNutrientsV1;
};

export type AiAssistantMealItemV1 = {
  name: string;
  portion: string | null;
  recipe_id: number | null;
};

/** meal_card@1: one meal of the day with its foods and portions. */
export type MealCardPropsV1 = {
  date: string;
  /** With meal_id, lets the recipe screen show the client's own portions. */
  menu_id: number | null;
  meal_id: number | null;
  menu_title: string | null;
  meal_name: string;
  /** 1-based position of the meal in the day. */
  meal_number: number;
  meal_count: number;
  nutrients: AiAssistantNutrientsV1;
  items: AiAssistantMealItemV1[];
  recipes: { id: number; title: string }[];
};

/** next_workout@1: the session the client does next, in program order. */
export type NextWorkoutPropsV1 = {
  program_name: string | null;
  name: string;
  focus: string | null;
  scheduled_date: string | null;
  /** Whole days between scheduled_date and today; 0 if on time. */
  days_late: number;
  status: 'pending' | 'in_progress' | 'abandoned';
  exercise_count: number | null;
  total_sets: number | null;
  completed_sessions: number;
  total_sessions: number;
};

export type ExerciseListItemV1 = {
  name: string;
  phase: 'warmup' | 'main' | 'cooldown';
  sets: number | null;
  /** "8-12", "10" or null when the exercise goes by time. */
  reps: string | null;
  duration_seconds: number | null;
  rest_seconds: number | null;
  /** "RIR 1-2", "RPE 8" or "70%"; null when not prescribed. */
  effort: string | null;
};

/** exercise_list@1: the exercises of one training session. */
export type ExerciseListPropsV1 = {
  program_name: string | null;
  session_name: string;
  focus: string | null;
  scheduled_date: string | null;
  status: 'pending' | 'in_progress' | 'abandoned' | 'completed';
  /** At most 20, in the program order; exercise_count says how many exist. */
  exercises: ExerciseListItemV1[];
  exercise_count: number;
  total_sets: number | null;
};

export type TrendMetric = 'weight_kg' | 'body_fat_pct' | 'muscle_mass_kg' | 'waist_cm' | 'hip_cm';

export type TrendRange = '1m' | '3m' | '6m' | '1y' | 'all';

/** trend_chart@1: one body measurement over time. */
export type TrendChartPropsV1 = {
  metric: TrendMetric;
  /** Spanish label, e.g. "Peso". */
  label: string;
  unit: 'kg' | '%' | 'cm';
  range: TrendRange;
  /** Oldest first, at most 60; dates are YYYY-MM-DD. */
  points: { date: string; value: number }[];
  first: number;
  last: number;
  /** last - first, rounded to one decimal. */
  change: number;
};

/** memory_saved@1: a fact the assistant now remembers, with Deshacer. */
export type MemorySavedPropsV1 = {
  memory_id: string;
  content: string;
  category: 'preference' | 'routine' | 'goal' | 'other';
};

export type FoodSwapOptionV1 = {
  food_id: number;
  name: string;
  /** The portion that keeps the same equivalents, e.g. "1 taza" or "120 g". */
  portion: string | null;
  calories_kcal: number | null;
};

/**
 * food_swap@1: equivalents for one food of the day's menu. Applied by the
 * app with PUT /menus/:menu_id/items/:menu_item_id/client-swap after the
 * client confirms.
 */
export type FoodSwapPropsV1 = {
  date: string;
  menu_id: number;
  menu_item_id: number;
  meal_name: string;
  recipe_title: string | null;
  current: { food_id: number; name: string; portion: string | null };
  /** The plan's own food, when the client already swapped this one. */
  original_name: string | null;
  options: FoodSwapOptionV1[];
};

export type DailyMenuOptionV1 = {
  menu_id: number;
  title: string;
  calories_kcal: number | null;
  meal_count: number | null;
};

/**
 * daily_menu_choice@1: the menus the professional left for a day. Applied by
 * the app with PATCH /menus/daily/primary-selection after the client confirms.
 */
export type DailyMenuChoicePropsV1 = {
  date: string;
  current_menu_id: number | null;
  current_title: string | null;
  options: DailyMenuOptionV1[];
};

export type MuscleVolumeRowV1 = {
  name: string;
  effective_sets: number;
  total_sets: number;
};

/**
 * muscle_volume@1: the week's planned sets per muscle. Effective sets are
 * those at RIR 3 or less, RPE 7 or more, or 65 % 1RM or more; secondary
 * muscles count half. It is what the program plans, not what was logged.
 */
export type MuscleVolumePropsV1 = {
  week_start: string;
  week_end: string;
  /** The program's microcycle when the period is the current one. */
  microcycle: string | null;
  sessions: number;
  total_effective_sets: number;
  muscles: MuscleVolumeRowV1[];
};

export type LiftMetricV1 = 'best_weight' | 'e1rm' | 'top_set_weight' | 'best_reps' | 'best_hold';
export type LiftUnitV1 = 'kg' | 'reps' | 's';
export type LiftTrendV1 = 'rising' | 'stable' | 'declining' | 'insufficient';
export type LiftRangeV1 = '4w' | '8w' | '12w' | 'all';

export type LiftProgressItemV1 = {
  /** Opens /workouts/exercises/[exerciseId]. */
  exercise_id: string;
  name: string;
  metric: LiftMetricV1;
  unit: LiftUnitV1;
  sessions: number;
  last_performed_on: string | null;
  latest: number | null;
  latest_reps: number | null;
  first: number | null;
  change: number | null;
  trend: LiftTrendV1 | null;
  /** One value per session, oldest first. */
  points: number[];
};

/** lift_progress@1: logged loads of one or more exercises over a range. */
export type LiftProgressPropsV1 = {
  range: LiftRangeV1;
  exercises: LiftProgressItemV1[];
};

/** One reference of a general answer, checked against PubMed and Crossref. */
export type AiAssistantSourceV1 = {
  /** The number the answer uses for it: [1], [2]. */
  n: number;
  /** The line as the model wrote it, without the number. */
  citation: string;
  /** A matching record was found; only then are the fields below set. */
  verified: boolean;
  title: string | null;
  /** "Kreider RB, Kalman DS, Antonio J, et al." */
  authors: string | null;
  journal: string | null;
  year: number | null;
  doi: string | null;
  pmid: string | null;
  /** https://doi.org/… or https://pubmed.ncbi.nlm.nih.gov/…/ */
  url: string | null;
  /**
   * The site the link leads to, "biomedcentral.com". Only on a verified
   * source whose site was found; absent in messages sent before it existed.
   */
  site?: string | null;
  /** Its short name for the source's tag: "BioMed Central", "PubMed". */
  site_name?: string | null;
  /** The site's icon, data:image/png;base64,… (at most 12 KB); null if none. */
  site_icon?: string | null;
};

/**
 * source_list@1: the references of a general answer. Not a card: it goes
 * with the text, as tappable citations and the list of sources under it.
 */
export type SourceListPropsV1 = {
  sources: AiAssistantSourceV1[];
};

export type HealthMetricV1 =
  | 'steps'
  | 'active_energy_kcal'
  | 'exercise_minutes'
  | 'total_energy_kcal'
  | 'sleep_minutes'
  | 'sleep_efficiency_pct'
  | 'resting_hr_bpm'
  | 'hrv_ms';
export type HealthUnitV1 = 'pasos' | 'kcal' | 'min' | 'h' | '%' | 'lpm' | 'ms';
export type HealthRangeV1 = '7d' | '14d' | '30d';

/**
 * health_trend@1: one metric synced from Apple Health or Health Connect, day
 * by day. Only arrives when the client let the copilot read its category.
 */
export type HealthTrendPropsV1 = {
  metric: HealthMetricV1;
  /** Spanish label, e.g. "Pasos". */
  label: string;
  /** Sleep comes in hours. */
  unit: HealthUnitV1;
  range: HealthRangeV1;
  /** Days with a value, oldest first. */
  points: Array<{ date: string; value: number }>;
  days: number;
  days_with_data: number;
  average: number;
  min: number;
  max: number;
};

export type AiAssistantUiPropsByComponent = {
  macro_rings: { 1: MacroRingsPropsV1 };
  meal_card: { 1: MealCardPropsV1 };
  next_workout: { 1: NextWorkoutPropsV1 };
  exercise_list: { 1: ExerciseListPropsV1 };
  trend_chart: { 1: TrendChartPropsV1 };
  memory_saved: { 1: MemorySavedPropsV1 };
  food_swap: { 1: FoodSwapPropsV1 };
  daily_menu_choice: { 1: DailyMenuChoicePropsV1 };
  muscle_volume: { 1: MuscleVolumePropsV1 };
  lift_progress: { 1: LiftProgressPropsV1 };
  source_list: { 1: SourceListPropsV1 };
  health_trend: { 1: HealthTrendPropsV1 };
};

export type AiAssistantUiComponent = keyof AiAssistantUiPropsByComponent;

type UiPartOf<C extends AiAssistantUiComponent> = {
  [V in keyof AiAssistantUiPropsByComponent[C]]: {
    type: 'ui';
    /** Unique within the message, e.g. "ui_1". */
    id: string;
    component: C;
    version: V;
    props: AiAssistantUiPropsByComponent[C][V];
    /** The card in one line: what the model and screen readers get. */
    summary: string;
  };
}[keyof AiAssistantUiPropsByComponent[C]];

export type AiAssistantUiPart = {
  [C in AiAssistantUiComponent]: UiPartOf<C>;
}[AiAssistantUiComponent];

export type AiAssistantTextPart = { type: 'text'; text: string };

export type AiAssistantPart = AiAssistantTextPart | AiAssistantUiPart;

/** A card's "component@version" key, as announced in ui_capabilities. */
export type AiAssistantUiKey = `${AiAssistantUiComponent}@${number}`;
