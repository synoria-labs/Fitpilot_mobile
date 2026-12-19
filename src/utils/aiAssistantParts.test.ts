import { describe, expect, it } from 'vitest';
import type { AiAssistantUiPart } from '../types/aiAssistantUi';
import {
  AI_ASSISTANT_UI_CAPABILITIES,
  aiAssistantTargetProgress,
  describeAiAssistantCardDate,
  getAiAssistantCards,
  describeAiAssistantLiftChange,
  describeAiAssistantWeek,
  formatAiAssistantLift,
  insertAiAssistantStreamedCard,
  latestAiAssistantCardAction,
  sanitizeAiAssistantCardActions,
  sanitizeAiAssistantPart,
  sanitizeAiAssistantParts,
  stripAiAssistantCardLines,
  validateDailyMenuChoiceV1,
  validateFoodSwapV1,
  validateLiftProgressV1,
  validateMacroRingsV1,
  validateMuscleVolumeV1,
  validateMealCardV1,
  validateNextWorkoutV1,
} from './aiAssistantParts';

const nutrients = { calories_kcal: 2100, protein_g: 150, carbs_g: 220, fat_g: 70 };

const macroRings = {
  date: '2026-12-18',
  menu_title: 'Definición',
  plan: nutrients,
  target: { calories_kcal: 2200, protein_g: 160, carbs_g: null, fat_g: null },
};

const mealCard = {
  date: '2026-12-18',
  menu_id: 12,
  meal_id: 34,
  menu_title: 'Definición',
  meal_name: 'Desayuno',
  meal_number: 1,
  meal_count: 5,
  nutrients,
  items: [{ name: 'Avena', portion: '60 g', recipe_id: null }],
  recipes: [{ id: 7, title: 'Hot cakes de avena' }],
};

const nextWorkout = {
  program_name: 'Hipertrofia',
  name: 'Torso A',
  focus: 'Pecho y espalda',
  scheduled_date: '2026-12-17',
  days_late: 1,
  status: 'pending',
  exercise_count: 6,
  total_sets: 18,
  completed_sessions: 4,
  total_sessions: 24,
};

const card = (id: string, component = 'macro_rings', props: unknown = macroRings) => ({
  type: 'ui',
  id,
  component,
  version: 1,
  props,
  summary: `Tarjeta ${id}`,
});

describe('card validators', () => {
  it('accepts well formed props', () => {
    expect(validateMacroRingsV1(macroRings)).toEqual(macroRings);
    expect(validateMealCardV1(mealCard)).toMatchObject({ meal_name: 'Desayuno', menu_id: 12 });
    expect(validateNextWorkoutV1(nextWorkout)).toMatchObject({ name: 'Torso A', days_late: 1 });
  });

  it('keeps a meal without ids, so older answers still show', () => {
    const { menu_id: _menu, meal_id: _meal, ...withoutIds } = mealCard;
    expect(validateMealCardV1(withoutIds)).toMatchObject({ menu_id: null, meal_id: null });
  });

  it('rejects malformed props', () => {
    expect(validateMacroRingsV1({ ...macroRings, date: 'mañana' })).toBeNull();
    expect(validateMacroRingsV1({ ...macroRings, plan: { ...nutrients, fat_g: '70' } })).toBeNull();
    expect(validateMealCardV1({ ...mealCard, meal_name: '' })).toBeNull();
    expect(validateMealCardV1({ ...mealCard, meal_id: -1 })).toBeNull();
    expect(validateNextWorkoutV1({ ...nextWorkout, status: 'done' })).toBeNull();
    expect(validateNextWorkoutV1(null)).toBeNull();
  });

  it('announces every card it can draw', () => {
    expect(AI_ASSISTANT_UI_CAPABILITIES).toEqual([
      'macro_rings@1',
      'meal_card@1',
      'next_workout@1',
      'exercise_list@1',
      'trend_chart@1',
      'memory_saved@1',
      'food_swap@1',
      'daily_menu_choice@1',
      'muscle_volume@1',
      'lift_progress@1',
      'source_list@1',
      'health_trend@1',
    ]);
  });
});

const foodSwap = {
  date: '2026-12-18',
  menu_id: 12,
  menu_item_id: 90,
  meal_name: 'Desayuno',
  recipe_title: null,
  current: { food_id: 5, name: 'Avena', portion: '40 g' },
  original_name: null,
  options: [
    { food_id: 6, name: 'Pan integral', portion: '1 rebanada', calories_kcal: 80 },
    { food_id: 7, name: 'Tortilla de maíz', portion: '1 pieza', calories_kcal: null },
  ],
};

const menuChoice = {
  date: '2026-12-18',
  current_menu_id: 12,
  current_title: 'Definición A',
  options: [
    { menu_id: 12, title: 'Definición A', calories_kcal: 2100, meal_count: 5 },
    { menu_id: 13, title: 'Definición B', calories_kcal: 2050, meal_count: null },
  ],
};

describe('proposal card validators', () => {
  it('accepts a food swap and a menu choice', () => {
    expect(validateFoodSwapV1(foodSwap)).toEqual(foodSwap);
    expect(validateDailyMenuChoiceV1(menuChoice)).toEqual(menuChoice);
  });

  it('rejects a swap without the ids the app needs to apply it', () => {
    expect(validateFoodSwapV1({ ...foodSwap, menu_item_id: 0 })).toBeNull();
    expect(validateFoodSwapV1({ ...foodSwap, current: { ...foodSwap.current, food_id: 'x' } })).toBeNull();
    expect(validateFoodSwapV1({ ...foodSwap, options: [] })).toBeNull();
    expect(validateFoodSwapV1({ ...foodSwap, options: [{ name: 'Pan' }] })).toBeNull();
  });

  it('rejects a menu choice with fewer than two menus', () => {
    expect(validateDailyMenuChoiceV1({ ...menuChoice, options: [menuChoice.options[0]] })).toBeNull();
    expect(validateDailyMenuChoiceV1({ ...menuChoice, date: 'hoy' })).toBeNull();
  });
});

describe('card actions', () => {
  const at = '2026-12-18T12:00:00.000Z';

  it('keeps only well formed actions', () => {
    expect(
      sanitizeAiAssistantCardActions([
        { card_id: 'ui_1', action: 'food_swap', status: 'applied', detail: { from: 'Avena', to: 'Pan' }, at },
        { card_id: 'ui_1', action: 'pay', status: 'applied', detail: {}, at },
        { card_id: 'ui_2', action: 'daily_menu_choice', status: 'maybe', detail: {}, at },
        'basura',
      ]),
    ).toEqual([
      { card_id: 'ui_1', action: 'food_swap', status: 'applied', detail: { from: 'Avena', to: 'Pan' }, at },
    ]);
    expect(sanitizeAiAssistantCardActions('nada')).toBeUndefined();
    expect(sanitizeAiAssistantCardActions([])).toBeUndefined();
  });

  it('shows the last real change of each card, skipping failed tries', () => {
    const actions = [
      { card_id: 'ui_1', action: 'food_swap' as const, status: 'applied' as const, detail: { to: 'Pan' }, at },
      { card_id: 'ui_2', action: 'daily_menu_choice' as const, status: 'applied' as const, detail: {}, at },
      { card_id: 'ui_1', action: 'food_swap' as const, status: 'failed' as const, detail: {}, at },
    ];
    expect(latestAiAssistantCardAction(actions, 'ui_1')).toMatchObject({ status: 'applied', detail: { to: 'Pan' } });
    expect(latestAiAssistantCardAction(actions, 'ui_3')).toBeNull();
    expect(latestAiAssistantCardAction(undefined, 'ui_1')).toBeNull();
  });
});

describe('sanitizeAiAssistantPart', () => {
  it('keeps known cards and text', () => {
    expect(sanitizeAiAssistantPart(card('ui_1'))).toMatchObject({ id: 'ui_1', component: 'macro_rings' });
    expect(sanitizeAiAssistantPart({ type: 'text', text: 'Hola' })).toEqual({ type: 'text', text: 'Hola' });
  });

  it('drops unknown components, versions and bad props', () => {
    expect(sanitizeAiAssistantPart(card('ui_1', 'trend_chart'))).toBeNull();
    expect(sanitizeAiAssistantPart({ ...card('ui_1'), version: 2 })).toBeNull();
    expect(sanitizeAiAssistantPart(card('ui_1', 'meal_card', macroRings))).toBeNull();
    expect(sanitizeAiAssistantPart({ ...card('ui_1'), summary: '' })).toBeNull();
  });

  it('returns undefined when nothing survives', () => {
    expect(sanitizeAiAssistantParts(undefined)).toBeUndefined();
    expect(sanitizeAiAssistantParts([card('ui_1', 'unknown')])).toBeUndefined();
    expect(sanitizeAiAssistantParts([card('ui_1'), { type: 'text', text: 'ok' }])).toHaveLength(2);
  });
});

describe('stripAiAssistantCardLines', () => {
  it('hides the lines the backend keeps for the model', () => {
    expect(
      stripAiAssistantCardLines('[Tarjeta: Macros de hoy]\n[Tarjeta: Desayuno]\n\nVas bien hoy.'),
    ).toBe('Vas bien hoy.');
  });

  it('leaves ordinary text alone', () => {
    expect(stripAiAssistantCardLines('Come [Tarjeta: algo] más tarde')).toBe(
      'Come [Tarjeta: algo] más tarde',
    );
    expect(stripAiAssistantCardLines('Hola')).toBe('Hola');
  });
});

describe('insertAiAssistantStreamedCard', () => {
  const a = sanitizeAiAssistantPart(card('ui_1')) as AiAssistantUiPart;
  const b = sanitizeAiAssistantPart(card('ui_2')) as AiAssistantUiPart;

  it('places cards by index and replaces a repeated id', () => {
    const first = insertAiAssistantStreamedCard(undefined, b, 1);
    const both = insertAiAssistantStreamedCard(first, a, 0);
    expect(both.map((part) => (part as AiAssistantUiPart).id)).toEqual(['ui_1', 'ui_2']);
    expect(insertAiAssistantStreamedCard(both, a, 0)).toHaveLength(2);
    expect(getAiAssistantCards(both)).toHaveLength(2);
  });
});

describe('card helpers', () => {
  it('names the date of the data', () => {
    expect(describeAiAssistantCardDate('2026-12-18', '2026-12-18')).toBe('Hoy');
    expect(describeAiAssistantCardDate('2026-12-17', '2026-12-18')).toBe('Ayer');
    expect(describeAiAssistantCardDate('2026-12-19', '2026-12-18')).toBe('Mañana');
    expect(describeAiAssistantCardDate('2026-12-15', '2026-12-18')).toBe('15 dic');
    expect(describeAiAssistantCardDate('nope', '2026-12-18')).toBe('');
  });

  it('measures progress only against a real target', () => {
    expect(aiAssistantTargetProgress(80, 160)).toBe(0.5);
    expect(aiAssistantTargetProgress(200, 160)).toBe(1);
    expect(aiAssistantTargetProgress(80, null)).toBeNull();
    expect(aiAssistantTargetProgress(null, 160)).toBeNull();
    expect(aiAssistantTargetProgress(80, 0)).toBeNull();
  });
});

const muscleVolume = {
  week_start: '2026-12-16',
  week_end: '2026-12-22',
  microcycle: 'Semana 3',
  sessions: 2,
  total_effective_sets: 18.5,
  muscles: [
    { name: 'Cuádriceps', effective_sets: 8, total_sets: 9 },
    { name: 'Glúteos', effective_sets: 4.5, total_sets: 6 },
  ],
};

const liftProgress = {
  range: '8w',
  exercises: [
    {
      exercise_id: '5',
      name: 'Sentadilla trasera',
      metric: 'best_weight',
      unit: 'kg',
      sessions: 4,
      last_performed_on: '2026-12-14',
      latest: 100,
      latest_reps: 8,
      first: 90,
      change: 10,
      trend: 'rising',
      points: [90, 92.5, 95, 100],
    },
  ],
};

describe('training card validators', () => {
  it('accepts the week volume and the loads', () => {
    expect(validateMuscleVolumeV1(muscleVolume)).toEqual(muscleVolume);
    expect(validateMuscleVolumeV1({ ...muscleVolume, microcycle: null })).toMatchObject({ microcycle: null });
    expect(validateLiftProgressV1(liftProgress)).toEqual(liftProgress);
  });

  it('rejects volume rows that are not half sets and loads without an id', () => {
    expect(
      validateMuscleVolumeV1({ ...muscleVolume, muscles: [{ name: 'Pecho', effective_sets: 2.3, total_sets: 3 }] }),
    ).toBeNull();
    expect(validateMuscleVolumeV1({ ...muscleVolume, muscles: [] })).toBeNull();
    expect(
      validateLiftProgressV1({ ...liftProgress, exercises: [{ ...liftProgress.exercises[0], exercise_id: '../5' }] }),
    ).toBeNull();
    expect(validateLiftProgressV1({ ...liftProgress, range: '3m' })).toBeNull();
    expect(
      validateLiftProgressV1({ ...liftProgress, exercises: [{ ...liftProgress.exercises[0], points: [1, 'x'] }] }),
    ).toBeNull();
  });

  it('writes loads and weeks the way the cards show them', () => {
    expect(formatAiAssistantLift(92.5, 'kg')).toBe('92.5 kg');
    expect(describeAiAssistantLiftChange(10, 'kg')).toBe('+10 kg');
    expect(describeAiAssistantLiftChange(-2.5, 'kg')).toBe('−2.5 kg');
    expect(describeAiAssistantLiftChange(0, 'reps')).toBe('Sin cambio');
    expect(describeAiAssistantWeek('2026-12-14', '2026-12-20')).toBe('14 al 20 dic');
    expect(describeAiAssistantWeek('2026-12-29', '2027-01-04')).toBe('29 dic al 4 ene');
  });
});
