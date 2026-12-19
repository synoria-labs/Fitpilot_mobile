import type { AiAssistantCardAction } from '../types/aiAssistant';
import type {
  ExerciseListItemV1,
  DailyMenuChoicePropsV1,
  DailyMenuOptionV1,
  ExerciseListPropsV1,
  FoodSwapOptionV1,
  FoodSwapPropsV1,
  MemorySavedPropsV1,
  TrendChartPropsV1,
  AiAssistantMealItemV1,
  AiAssistantNutrientsV1,
  AiAssistantPart,
  AiAssistantUiPart,
  MacroRingsPropsV1,
  MealCardPropsV1,
  NextWorkoutPropsV1,
  LiftProgressItemV1,
  LiftProgressPropsV1,
  AiAssistantSourceV1,
  SourceListPropsV1,
  LiftRangeV1,
  LiftUnitV1,
  MuscleVolumePropsV1,
  MuscleVolumeRowV1,
  HealthTrendPropsV1,
} from '../types/aiAssistantUi';

/**
 * Hand-written guards for the assistant's cards, as for the rest of the
 * stored history. A card whose props do not pass is dropped and the text
 * still shows: a bad card never breaks the conversation.
 */

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TEXT = 200;
const MAX_ITEMS = 40;

const text = (value: unknown, max = MAX_TEXT): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;

const textOrNull = (value: unknown): string | null | undefined =>
  value === null || value === undefined ? null : (text(value) ?? undefined);

const finiteOrNull = (value: unknown): number | null | undefined => {
  if (value === null || value === undefined) return null;
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

const wholeNumber = (value: unknown, min = 0): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= min ? value : null;

/** A positive id, null when absent, undefined when malformed. */
const optionalId = (value: unknown): number | null | undefined => {
  if (value === null || value === undefined) return null;
  return wholeNumber(value, 1) ?? undefined;
};

const dateKey = (value: unknown): string | null =>
  typeof value === 'string' && DATE_KEY.test(value) ? value : null;

const nutrients = (value: unknown): AiAssistantNutrientsV1 | null => {
  if (!isObject(value)) return null;
  const result = {
    calories_kcal: finiteOrNull(value.calories_kcal),
    protein_g: finiteOrNull(value.protein_g),
    carbs_g: finiteOrNull(value.carbs_g),
    fat_g: finiteOrNull(value.fat_g),
  };
  return Object.values(result).some((entry) => entry === undefined)
    ? null
    : (result as AiAssistantNutrientsV1);
};

export const validateMacroRingsV1 = (value: unknown): MacroRingsPropsV1 | null => {
  if (!isObject(value)) return null;
  const date = dateKey(value.date);
  const menuTitle = textOrNull(value.menu_title);
  const plan = nutrients(value.plan);
  const target = nutrients(value.target);
  if (!date || menuTitle === undefined || !plan || !target) return null;
  return { date, menu_title: menuTitle, plan, target };
};

const mealItem = (value: unknown): AiAssistantMealItemV1 | null => {
  if (!isObject(value)) return null;
  const name = text(value.name);
  const portion = textOrNull(value.portion);
  const recipeId =
    value.recipe_id === null || value.recipe_id === undefined
      ? null
      : wholeNumber(value.recipe_id, 1);
  if (!name || portion === undefined) return null;
  if (recipeId === null && value.recipe_id !== null && value.recipe_id !== undefined) {
    return null;
  }
  return { name, portion, recipe_id: recipeId };
};

export const validateMealCardV1 = (value: unknown): MealCardPropsV1 | null => {
  if (!isObject(value)) return null;
  const date = dateKey(value.date);
  const menuTitle = textOrNull(value.menu_title);
  const mealName = text(value.meal_name);
  const mealNumber = wholeNumber(value.meal_number, 1);
  const mealCount = wholeNumber(value.meal_count, 1);
  const mealNutrients = nutrients(value.nutrients);
  const menuId = optionalId(value.menu_id);
  const mealId = optionalId(value.meal_id);
  if (
    menuId === undefined ||
    mealId === undefined ||
    !date ||
    menuTitle === undefined ||
    !mealName ||
    mealNumber === null ||
    mealCount === null ||
    !mealNutrients ||
    !Array.isArray(value.items) ||
    !Array.isArray(value.recipes)
  ) {
    return null;
  }
  const items = value.items.slice(0, MAX_ITEMS).map(mealItem);
  if (items.some((item) => item === null)) return null;
  const recipes: MealCardPropsV1['recipes'] = [];
  for (const recipe of value.recipes.slice(0, MAX_ITEMS)) {
    const id = isObject(recipe) ? wholeNumber(recipe.id, 1) : null;
    const title = isObject(recipe) ? text(recipe.title) : null;
    if (id === null || !title) return null;
    recipes.push({ id, title });
  }
  return {
    date,
    menu_id: menuId,
    meal_id: mealId,
    menu_title: menuTitle,
    meal_name: mealName,
    meal_number: mealNumber,
    meal_count: mealCount,
    nutrients: mealNutrients,
    items: items as AiAssistantMealItemV1[],
    recipes,
  };
};

const SESSION_STATUSES = ['pending', 'in_progress', 'abandoned'] as const;

export const validateNextWorkoutV1 = (value: unknown): NextWorkoutPropsV1 | null => {
  if (!isObject(value)) return null;
  const name = text(value.name);
  const programName = textOrNull(value.program_name);
  const focus = textOrNull(value.focus);
  const scheduled =
    value.scheduled_date === null || value.scheduled_date === undefined
      ? null
      : dateKey(value.scheduled_date);
  const daysLate = wholeNumber(value.days_late);
  const status = SESSION_STATUSES.find((entry) => entry === value.status);
  const exerciseCount =
    value.exercise_count === null || value.exercise_count === undefined
      ? null
      : wholeNumber(value.exercise_count);
  const totalSets =
    value.total_sets === null || value.total_sets === undefined
      ? null
      : wholeNumber(value.total_sets);
  const completed = wholeNumber(value.completed_sessions);
  const total = wholeNumber(value.total_sessions);
  if (
    !name ||
    programName === undefined ||
    focus === undefined ||
    (scheduled === null && value.scheduled_date != null) ||
    daysLate === null ||
    !status ||
    (exerciseCount === null && value.exercise_count != null) ||
    (totalSets === null && value.total_sets != null) ||
    completed === null ||
    total === null
  ) {
    return null;
  }
  return {
    program_name: programName,
    name,
    focus,
    scheduled_date: scheduled,
    days_late: daysLate,
    status,
    exercise_count: exerciseCount,
    total_sets: totalSets,
    completed_sessions: completed,
    total_sessions: total,
  };
};

const EXERCISE_PHASES = ['warmup', 'main', 'cooldown'] as const;
const LIST_STATUSES = ['pending', 'in_progress', 'abandoned', 'completed'] as const;
const MAX_EXERCISES = 20;

/** A whole number, null when absent, undefined when malformed. */
const optionalWhole = (value: unknown): number | null | undefined => {
  if (value === null || value === undefined) return null;
  return wholeNumber(value) ?? undefined;
};

const exerciseItem = (value: unknown): ExerciseListItemV1 | null => {
  if (!isObject(value)) return null;
  const name = text(value.name);
  const phase = EXERCISE_PHASES.find((entry) => entry === value.phase);
  const sets = optionalWhole(value.sets);
  const reps = textOrNull(value.reps);
  const duration = optionalWhole(value.duration_seconds);
  const rest = optionalWhole(value.rest_seconds);
  const effort = textOrNull(value.effort);
  if (
    !name ||
    !phase ||
    sets === undefined ||
    reps === undefined ||
    duration === undefined ||
    rest === undefined ||
    effort === undefined
  ) {
    return null;
  }
  return {
    name,
    phase,
    sets,
    reps,
    duration_seconds: duration,
    rest_seconds: rest,
    effort,
  };
};

export const validateExerciseListV1 = (value: unknown): ExerciseListPropsV1 | null => {
  if (!isObject(value)) return null;
  const sessionName = text(value.session_name);
  const programName = textOrNull(value.program_name);
  const focus = textOrNull(value.focus);
  const scheduled =
    value.scheduled_date === null || value.scheduled_date === undefined
      ? null
      : dateKey(value.scheduled_date);
  const status = LIST_STATUSES.find((entry) => entry === value.status);
  const exerciseCount = wholeNumber(value.exercise_count);
  const totalSets = optionalWhole(value.total_sets);
  if (
    !sessionName ||
    programName === undefined ||
    focus === undefined ||
    (scheduled === null && value.scheduled_date != null) ||
    !status ||
    exerciseCount === null ||
    totalSets === undefined ||
    !Array.isArray(value.exercises) ||
    value.exercises.length === 0
  ) {
    return null;
  }
  const exercises = value.exercises.slice(0, MAX_EXERCISES).map(exerciseItem);
  if (exercises.some((item) => item === null)) return null;
  return {
    program_name: programName,
    session_name: sessionName,
    focus,
    scheduled_date: scheduled,
    status,
    exercises: exercises as ExerciseListItemV1[],
    exercise_count: Math.max(exerciseCount, exercises.length),
    total_sets: totalSets,
  };
};

const TREND_METRICS = ['weight_kg', 'body_fat_pct', 'muscle_mass_kg', 'waist_cm', 'hip_cm'] as const;
const TREND_RANGES = ['1m', '3m', '6m', '1y', 'all'] as const;
const TREND_UNITS = ['kg', '%', 'cm'] as const;
const MAX_TREND_POINTS = 60;

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export const validateTrendChartV1 = (value: unknown): TrendChartPropsV1 | null => {
  if (!isObject(value)) return null;
  const metric = TREND_METRICS.find((entry) => entry === value.metric);
  const range = TREND_RANGES.find((entry) => entry === value.range);
  const unit = TREND_UNITS.find((entry) => entry === value.unit);
  const label = text(value.label, 40);
  const first = finite(value.first);
  const last = finite(value.last);
  const change = finite(value.change);
  if (
    !metric ||
    !range ||
    !unit ||
    !label ||
    first === null ||
    last === null ||
    change === null ||
    !Array.isArray(value.points)
  ) {
    return null;
  }
  const points: TrendChartPropsV1['points'] = [];
  for (const point of value.points.slice(0, MAX_TREND_POINTS)) {
    const date = isObject(point) ? dateKey(point.date) : null;
    const pointValue = isObject(point) ? finite(point.value) : null;
    if (!date || pointValue === null) return null;
    points.push({ date, value: pointValue });
  }
  // A trend needs two points to be a line.
  if (points.length < 2) return null;
  return { metric, label, unit, range, points, first, last, change };
};

const MEMORY_CATEGORIES = ['preference', 'routine', 'goal', 'other'] as const;

export const validateMemorySavedV1 = (value: unknown): MemorySavedPropsV1 | null => {
  if (!isObject(value)) return null;
  const memoryId = text(value.memory_id, 64);
  const content = text(value.content, 200);
  const category = MEMORY_CATEGORIES.find((entry) => entry === value.category);
  if (!memoryId || !content || !category) return null;
  return { memory_id: memoryId, content, category };
};

const MAX_SWAP_OPTIONS = 5;
const MAX_MENU_OPTIONS = 6;

const foodSwapOption = (value: unknown): FoodSwapOptionV1 | null => {
  if (!isObject(value)) return null;
  const foodId = wholeNumber(value.food_id, 1);
  const name = text(value.name, 120);
  const portion = textOrNull(value.portion);
  const calories = finiteOrNull(value.calories_kcal);
  if (foodId === null || !name || portion === undefined || calories === undefined) return null;
  return { food_id: foodId, name, portion, calories_kcal: calories };
};

export const validateFoodSwapV1 = (value: unknown): FoodSwapPropsV1 | null => {
  if (!isObject(value)) return null;
  const date = dateKey(value.date);
  const menuId = wholeNumber(value.menu_id, 1);
  const menuItemId = wholeNumber(value.menu_item_id, 1);
  const mealName = text(value.meal_name);
  const recipeTitle = textOrNull(value.recipe_title);
  const originalName = textOrNull(value.original_name);
  const current = isObject(value.current) ? value.current : null;
  const currentId = current ? wholeNumber(current.food_id, 1) : null;
  const currentName = current ? text(current.name, 120) : null;
  const currentPortion = current ? textOrNull(current.portion) : undefined;
  if (
    !date ||
    menuId === null ||
    menuItemId === null ||
    !mealName ||
    recipeTitle === undefined ||
    originalName === undefined ||
    currentId === null ||
    !currentName ||
    currentPortion === undefined ||
    !Array.isArray(value.options) ||
    value.options.length === 0
  ) {
    return null;
  }
  const options = value.options.slice(0, MAX_SWAP_OPTIONS).map(foodSwapOption);
  if (options.some((option) => option === null)) return null;
  return {
    date,
    menu_id: menuId,
    menu_item_id: menuItemId,
    meal_name: mealName,
    recipe_title: recipeTitle,
    current: { food_id: currentId, name: currentName, portion: currentPortion },
    original_name: originalName,
    options: options as FoodSwapOptionV1[],
  };
};

const menuOption = (value: unknown): DailyMenuOptionV1 | null => {
  if (!isObject(value)) return null;
  const menuId = wholeNumber(value.menu_id, 1);
  const title = text(value.title);
  const calories = finiteOrNull(value.calories_kcal);
  const meals =
    value.meal_count === null || value.meal_count === undefined ? null : wholeNumber(value.meal_count);
  if (menuId === null || !title || calories === undefined) return null;
  if (meals === null && value.meal_count != null) return null;
  return { menu_id: menuId, title, calories_kcal: calories, meal_count: meals };
};

export const validateDailyMenuChoiceV1 = (value: unknown): DailyMenuChoicePropsV1 | null => {
  if (!isObject(value)) return null;
  const date = dateKey(value.date);
  const currentId = optionalId(value.current_menu_id);
  const currentTitle = textOrNull(value.current_title);
  if (!date || currentId === undefined || currentTitle === undefined || !Array.isArray(value.options)) {
    return null;
  }
  const options = value.options.slice(0, MAX_MENU_OPTIONS).map(menuOption);
  if (options.length < 2 || options.some((option) => option === null)) return null;
  return {
    date,
    current_menu_id: currentId,
    current_title: currentTitle,
    options: options as DailyMenuOptionV1[],
  };
};

const MAX_MUSCLE_ROWS = 14;

const halfStep = (value: unknown): number | null => {
  const number = finite(value);
  return number !== null && number >= 0 && Number.isInteger(number * 2) ? number : null;
};

export const validateMuscleVolumeV1 = (value: unknown): MuscleVolumePropsV1 | null => {
  if (!isObject(value)) return null;
  const start = dateKey(value.week_start);
  const end = dateKey(value.week_end);
  const sessions = wholeNumber(value.sessions);
  const total = finite(value.total_effective_sets);
  const microcycle = textOrNull(value.microcycle);
  if (
    !start ||
    !end ||
    sessions === null ||
    total === null ||
    microcycle === undefined ||
    !Array.isArray(value.muscles)
  ) {
    return null;
  }
  const muscles: MuscleVolumeRowV1[] = [];
  for (const row of value.muscles.slice(0, MAX_MUSCLE_ROWS)) {
    const name = isObject(row) ? text(row.name, 60) : null;
    const effective = isObject(row) ? halfStep(row.effective_sets) : null;
    const totalSets = isObject(row) ? halfStep(row.total_sets) : null;
    if (!name || effective === null || totalSets === null) return null;
    muscles.push({ name, effective_sets: effective, total_sets: totalSets });
  }
  if (!muscles.length) return null;
  return { week_start: start, week_end: end, microcycle, sessions, total_effective_sets: total, muscles };
};

const LIFT_METRICS = ['best_weight', 'e1rm', 'top_set_weight', 'best_reps', 'best_hold'] as const;
const LIFT_UNITS = ['kg', 'reps', 's'] as const;
const LIFT_TRENDS = ['rising', 'stable', 'declining', 'insufficient'] as const;
const LIFT_RANGES = ['4w', '8w', '12w', 'all'] as const;
const MAX_LIFTS = 6;
const MAX_LIFT_POINTS = 20;

const liftItem = (value: unknown): LiftProgressItemV1 | null => {
  if (!isObject(value)) return null;
  const id = text(value.exercise_id, 32);
  const name = text(value.name, 80);
  const metric = LIFT_METRICS.find((entry) => entry === value.metric);
  const unit = LIFT_UNITS.find((entry) => entry === value.unit);
  const sessions = wholeNumber(value.sessions);
  const lastOn = value.last_performed_on === null ? null : dateKey(value.last_performed_on);
  const latest = finiteOrNull(value.latest);
  const latestReps = value.latest_reps === null || value.latest_reps === undefined ? null : wholeNumber(value.latest_reps, 1);
  const first = finiteOrNull(value.first);
  const change = finiteOrNull(value.change);
  const trend =
    value.trend === null || value.trend === undefined
      ? null
      : (LIFT_TRENDS.find((entry) => entry === value.trend) ?? undefined);
  if (
    !id ||
    !/^[\w-]+$/.test(id) ||
    !name ||
    !metric ||
    !unit ||
    sessions === null ||
    (lastOn === null && value.last_performed_on !== null) ||
    latest === undefined ||
    (latestReps === null && value.latest_reps != null) ||
    first === undefined ||
    change === undefined ||
    trend === undefined ||
    !Array.isArray(value.points)
  ) {
    return null;
  }
  const points = value.points.slice(-MAX_LIFT_POINTS).map(finite);
  if (points.some((point) => point === null)) return null;
  return {
    exercise_id: id,
    name,
    metric,
    unit,
    sessions,
    last_performed_on: lastOn,
    latest,
    latest_reps: latestReps,
    first,
    change,
    trend,
    points: points as number[],
  };
};

export const validateLiftProgressV1 = (value: unknown): LiftProgressPropsV1 | null => {
  if (!isObject(value)) return null;
  const range = LIFT_RANGES.find((entry) => entry === value.range);
  if (!range || !Array.isArray(value.exercises)) return null;
  const exercises = value.exercises.slice(0, MAX_LIFTS).map(liftItem);
  if (!exercises.length || exercises.some((item) => item === null)) return null;
  return { range, exercises: exercises as LiftProgressItemV1[] };
};

const LIFT_RANGE_LABELS: Record<LiftRangeV1, string> = {
  '4w': '4 semanas',
  '8w': '8 semanas',
  '12w': '12 semanas',
  all: 'Todo',
};

export const describeAiAssistantLiftRange = (range: LiftRangeV1) => LIFT_RANGE_LABELS[range];

const formatLiftNumber = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');

/** "100 kg", "12 reps" or "45 s". */
export const formatAiAssistantLift = (value: number, unit: LiftUnitV1) =>
  `${formatLiftNumber(value)} ${unit === 'kg' ? 'kg' : unit === 'reps' ? 'reps' : 's'}`;

/** "+10 kg", "−2.5 kg" or "Sin cambio". */
export const describeAiAssistantLiftChange = (change: number, unit: LiftUnitV1) =>
  change === 0
    ? 'Sin cambio'
    : `${change > 0 ? '+' : '−'}${formatAiAssistantLift(Math.abs(change), unit)}`;

const MAX_SOURCES = 5;
// Links only ever go to the DOI resolver or PubMed, whatever the payload says.
const SOURCE_URL = /^https:\/\/(doi\.org|pubmed\.ncbi\.nlm\.nih\.gov)\/\S+$/;

const SITE = /^(?=.{4,100}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/;
// The icon is drawn from these bytes, never fetched: only a small inline image.
const SITE_ICON = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
const SITE_ICON_MAX = 17_000;

/** site, site_name and site_icon when the payload has them right. */
const sourceSite = (value: Record<string, unknown>) => {
  const site = typeof value.site === 'string' && SITE.test(value.site) ? value.site : null;
  if (!site) return {};
  const icon =
    typeof value.site_icon === 'string' &&
    value.site_icon.length <= SITE_ICON_MAX &&
    SITE_ICON.test(value.site_icon)
      ? value.site_icon
      : null;
  return { site, site_name: text(value.site_name, 40) ?? site, site_icon: icon };
};

const sourceItem = (value: unknown): AiAssistantSourceV1 | null => {
  if (!isObject(value)) return null;
  const n = wholeNumber(value.n, 1);
  const citation = text(value.citation, 600);
  if (!n || !citation || typeof value.verified !== 'boolean') return null;
  const url = typeof value.url === 'string' && SOURCE_URL.test(value.url) ? value.url : null;
  const verified = value.verified && url !== null;
  return {
    n,
    citation,
    verified,
    title: verified ? text(value.title, 400) : null,
    authors: verified ? text(value.authors) : null,
    journal: verified ? text(value.journal) : null,
    year: verified ? wholeNumber(value.year, 1900) : null,
    doi: verified ? text(value.doi) : null,
    pmid: verified ? text(value.pmid, 20) : null,
    url: verified ? url : null,
    ...(verified ? sourceSite(value) : {}),
  };
};

export const validateSourceListV1 = (value: unknown): SourceListPropsV1 | null => {
  if (!isObject(value) || !Array.isArray(value.sources)) return null;
  const sources = value.sources
    .slice(0, MAX_SOURCES)
    .map(sourceItem)
    .filter((source): source is AiAssistantSourceV1 => source !== null);
  return sources.length ? { sources } : null;
};

const HEALTH_METRICS = [
  'steps',
  'active_energy_kcal',
  'exercise_minutes',
  'total_energy_kcal',
  'sleep_minutes',
  'sleep_efficiency_pct',
  'resting_hr_bpm',
  'hrv_ms',
] as const;
const HEALTH_UNITS = ['pasos', 'kcal', 'min', 'h', '%', 'lpm', 'ms'] as const;
const HEALTH_RANGES = ['7d', '14d', '30d'] as const;
const MAX_HEALTH_POINTS = 31;

export const validateHealthTrendV1 = (value: unknown): HealthTrendPropsV1 | null => {
  if (!isObject(value)) return null;
  const metric = HEALTH_METRICS.find((entry) => entry === value.metric);
  const unit = HEALTH_UNITS.find((entry) => entry === value.unit);
  const range = HEALTH_RANGES.find((entry) => entry === value.range);
  const label = text(value.label, 60);
  const days = wholeNumber(value.days, 1);
  const daysWithData = wholeNumber(value.days_with_data, 1);
  const average = finite(value.average);
  const min = finite(value.min);
  const max = finite(value.max);
  if (
    !metric ||
    !unit ||
    !range ||
    !label ||
    days === null ||
    daysWithData === null ||
    average === null ||
    min === null ||
    max === null ||
    !Array.isArray(value.points)
  ) {
    return null;
  }
  const points: HealthTrendPropsV1['points'] = [];
  for (const point of value.points.slice(0, MAX_HEALTH_POINTS)) {
    const date = isObject(point) ? dateKey(point.date) : null;
    const pointValue = isObject(point) ? finite(point.value) : null;
    if (!date || pointValue === null) return null;
    points.push({ date, value: pointValue });
  }
  if (!points.length) return null;
  return {
    metric,
    label,
    unit,
    range,
    points,
    days,
    days_with_data: daysWithData,
    average,
    min,
    max,
  };
};

/**
 * Every card this app can draw, by "component@version". It is also what the
 * app announces to the backend as ui_capabilities.
 */
export const AI_ASSISTANT_UI_VALIDATORS = {
  'macro_rings@1': validateMacroRingsV1,
  'meal_card@1': validateMealCardV1,
  'next_workout@1': validateNextWorkoutV1,
  'exercise_list@1': validateExerciseListV1,
  'trend_chart@1': validateTrendChartV1,
  'memory_saved@1': validateMemorySavedV1,
  'food_swap@1': validateFoodSwapV1,
  'daily_menu_choice@1': validateDailyMenuChoiceV1,
  'muscle_volume@1': validateMuscleVolumeV1,
  'lift_progress@1': validateLiftProgressV1,
  'source_list@1': validateSourceListV1,
  'health_trend@1': validateHealthTrendV1,
} as const;

export type AiAssistantKnownUiKey = keyof typeof AI_ASSISTANT_UI_VALIDATORS;

export const AI_ASSISTANT_UI_CAPABILITIES = Object.keys(
  AI_ASSISTANT_UI_VALIDATORS,
) as AiAssistantKnownUiKey[];

export const aiAssistantUiKey = (part: Pick<AiAssistantUiPart, 'component' | 'version'>) =>
  `${part.component}@${part.version}`;

const isKnownKey = (key: string): key is AiAssistantKnownUiKey =>
  Object.prototype.hasOwnProperty.call(AI_ASSISTANT_UI_VALIDATORS, key);

/** A card or text part as received or stored; null when unknown or malformed. */
export const sanitizeAiAssistantPart = (value: unknown): AiAssistantPart | null => {
  if (!isObject(value)) return null;
  if (value.type === 'text') {
    return typeof value.text === 'string' ? { type: 'text', text: value.text } : null;
  }
  if (value.type !== 'ui') return null;
  const id = text(value.id, 40);
  const summary = text(value.summary);
  if (!id || !summary || typeof value.component !== 'string') return null;
  if (typeof value.version !== 'number') return null;
  const key = `${value.component}@${value.version}`;
  if (!isKnownKey(key)) return null;
  const props = AI_ASSISTANT_UI_VALIDATORS[key](value.props);
  if (!props) return null;
  return {
    type: 'ui',
    id,
    component: value.component,
    version: value.version,
    props,
    summary,
  } as AiAssistantUiPart;
};

/** Undefined when there were no parts, so old messages stay as they were. */
export const sanitizeAiAssistantParts = (value: unknown): AiAssistantPart[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const parts = value
    .map(sanitizeAiAssistantPart)
    .filter((part): part is AiAssistantPart => part !== null);
  return parts.length ? parts : undefined;
};

export const getAiAssistantCards = (
  parts: readonly AiAssistantPart[] | null | undefined,
): AiAssistantUiPart[] =>
  (parts ?? []).filter(
    (part): part is AiAssistantUiPart => part.type === 'ui' && part.component !== 'source_list',
  );

/** The answer's checked references, empty when it has none. */
export const getAiAssistantSources = (
  parts: readonly AiAssistantPart[] | null | undefined,
): AiAssistantSourceV1[] => {
  for (const part of parts ?? []) {
    if (part.type === 'ui' && part.component === 'source_list') return part.props.sources;
  }
  return [];
};

const CARD_LINE = /^\[Tarjeta: [^\n]*\]$/;

/**
 * The answer as the client reads it: without the "[Tarjeta: …]" lines the
 * backend adds so the model remembers which cards it showed.
 */
export const stripAiAssistantCardLines = (content: string): string => {
  if (!content.includes('[Tarjeta: ')) return content;
  return content
    .split('\n')
    .filter((line) => !CARD_LINE.test(line.trim()))
    .join('\n')
    .replace(/^\s*\n/, '')
    .trim();
};

/** Places a card that arrived during the stream at its position. */
export const insertAiAssistantStreamedCard = (
  parts: readonly AiAssistantPart[] | undefined,
  card: AiAssistantUiPart,
  index: number,
): AiAssistantPart[] => {
  const cards = getAiAssistantCards(parts).filter((part) => part.id !== card.id);
  const position = Math.max(0, Math.min(index, cards.length));
  cards.splice(position, 0, card);
  return cards;
};

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** The date a card's data belongs to, as the card shows it: "Hoy", "Ayer" or "15 dic". */
export const describeAiAssistantCardDate = (date: string, today: string): string => {
  if (!DATE_KEY.test(date)) return '';
  const toUtc = (key: string) => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10));
  if (DATE_KEY.test(today)) {
    const offset = Math.round((toUtc(date) - toUtc(today)) / 86_400_000);
    if (offset === 0) return 'Hoy';
    if (offset === -1) return 'Ayer';
    if (offset === 1) return 'Mañana';
  }
  return `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
};

/** "14 al 20 dic" or "29 dic al 4 ene". */
export const describeAiAssistantWeek = (start: string, end: string): string => {
  if (!DATE_KEY.test(start) || !DATE_KEY.test(end)) return '';
  const month = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1];
  const day = (key: string) => Number(key.slice(8, 10));
  return month(start) === month(end)
    ? `${day(start)} al ${day(end)} ${month(end)}`
    : `${day(start)} ${month(start)} al ${day(end)} ${month(end)}`;
};

/** Share of a target, 0–1, or null when there is no target to measure against. */
export const aiAssistantTargetProgress = (
  value: number | null,
  target: number | null,
): number | null => {
  if (value === null || target === null || target <= 0) return null;
  return Math.max(0, Math.min(1, value / target));
};

const PHASE_LABELS: Record<ExerciseListItemV1['phase'], string> = {
  warmup: 'Calentamiento',
  main: 'Principal',
  cooldown: 'Enfriamiento',
};

export const describeAiAssistantExercisePhase = (phase: ExerciseListItemV1['phase']) =>
  PHASE_LABELS[phase];

const describeSeconds = (seconds: number): string => {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
};

/** One exercise's prescription as the card shows it: "3 × 8-12 · RIR 1-2 · 90 s". */
export const describeAiAssistantExercise = (exercise: ExerciseListItemV1): string => {
  const work = exercise.reps
    ? exercise.reps
    : exercise.duration_seconds !== null
      ? describeSeconds(exercise.duration_seconds)
      : null;
  const volume =
    exercise.sets !== null && work
      ? `${exercise.sets} × ${work}`
      : exercise.sets !== null
        ? `${exercise.sets} ${exercise.sets === 1 ? 'serie' : 'series'}`
        : work;
  return [
    volume,
    exercise.effort,
    exercise.rest_seconds ? `${describeSeconds(exercise.rest_seconds)} desc.` : null,
  ]
    .filter(Boolean)
    .join(' · ');
};

const RANGE_LABELS: Record<TrendChartPropsV1['range'], string> = {
  '1m': 'Último mes',
  '3m': 'Últimos 3 meses',
  '6m': 'Últimos 6 meses',
  '1y': 'Último año',
  all: 'Todo tu historial',
};

export const describeAiAssistantTrendRange = (range: TrendChartPropsV1['range']) =>
  RANGE_LABELS[range];

const formatMeasure = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1);

/** "82.4 kg" with the unit spaced as the app writes it ("18.2 %" stays "18.2%"). */
export const formatAiAssistantMeasure = (value: number, unit: TrendChartPropsV1['unit']) =>
  unit === '%' ? `${formatMeasure(value)}%` : `${formatMeasure(value)} ${unit}`;

/** "−1.2 kg", "+0.5 cm" or "Sin cambio". */
export const describeAiAssistantTrendChange = (
  change: number,
  unit: TrendChartPropsV1['unit'],
): string => {
  if (Math.abs(change) < 0.05) return 'Sin cambio';
  const sign = change > 0 ? '+' : '−';
  return `${sign}${formatAiAssistantMeasure(Math.abs(change), unit)}`;
};

const HEALTH_RANGE_LABELS: Record<HealthTrendPropsV1['range'], string> = {
  '7d': 'Últimos 7 días',
  '14d': 'Últimos 14 días',
  '30d': 'Últimos 30 días',
};

export const describeAiAssistantHealthRange = (range: HealthTrendPropsV1['range']) =>
  HEALTH_RANGE_LABELS[range];

/** "8,240 pasos", "7.2 h", "92%". */
export const formatAiAssistantHealthValue = (
  value: number,
  unit: HealthTrendPropsV1['unit'],
): string => {
  const number = Number.isInteger(value)
    ? value.toLocaleString('en-US')
    : value.toFixed(1);
  return unit === '%' ? `${number}%` : `${number} ${unit}`;
};

const MAX_QUICK_REPLIES = 3;
const MAX_QUICK_REPLY_LENGTH = 80;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The follow-up questions to offer, or undefined when there are none. */
export const sanitizeAiAssistantQuickReplies = (value: unknown): string[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const replies: string[] = [];
  for (const entry of value) {
    const reply = text(entry, MAX_QUICK_REPLY_LENGTH);
    if (reply && !replies.includes(reply)) replies.push(reply);
    if (replies.length === MAX_QUICK_REPLIES) break;
  }
  return replies.length ? replies : undefined;
};

/** The answer's id in the backend's usage log, or undefined. */
export const sanitizeAiAssistantGenerationId = (value: unknown): string | undefined =>
  typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : undefined;

const ACTION_KINDS = ['food_swap', 'daily_menu_choice'] as const;
const ACTION_STATUSES = ['applied', 'undone', 'failed'] as const;
const MAX_CARD_ACTIONS = 20;

/** What the client did with an answer's proposal cards, or undefined. */
export const sanitizeAiAssistantCardActions = (
  value: unknown,
): AiAssistantCardAction[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const actions: AiAssistantCardAction[] = [];
  for (const entry of value.slice(-MAX_CARD_ACTIONS)) {
    if (!isObject(entry)) continue;
    const cardId = text(entry.card_id, 40);
    const action = ACTION_KINDS.find((kind) => kind === entry.action);
    const status = ACTION_STATUSES.find((kind) => kind === entry.status);
    const detail = isObject(entry.detail) ? entry.detail : {};
    const from = text(detail.from, 120);
    const to = text(detail.to, 120);
    if (!cardId || !action || !status || typeof entry.at !== 'string') continue;
    actions.push({
      card_id: cardId,
      action,
      status,
      detail: { ...(from ? { from } : {}), ...(to ? { to } : {}) },
      at: entry.at,
    });
  }
  return actions.length ? actions : undefined;
};

/**
 * The last change made with one card, which is what the card shows. A failed
 * try changed nothing, so it is skipped.
 */
export const latestAiAssistantCardAction = (
  actions: readonly AiAssistantCardAction[] | undefined,
  cardId: string,
): AiAssistantCardAction | null => {
  const own = (actions ?? []).filter(
    (entry) => entry.card_id === cardId && entry.status !== 'failed',
  );
  return own.length ? own[own.length - 1] : null;
};
