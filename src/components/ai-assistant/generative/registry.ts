import type React from 'react';
import type { AiAssistantCardAction } from '../../../types/aiAssistant';
import {
  AI_ASSISTANT_UI_VALIDATORS,
  type AiAssistantKnownUiKey,
} from '../../../utils/aiAssistantParts';
import { DailyMenuChoiceCard } from './DailyMenuChoiceCard';
import { ExerciseListCard } from './ExerciseListCard';
import { FoodSwapCard } from './FoodSwapCard';
import { HealthTrendCard } from './HealthTrendCard';
import { LiftProgressCard } from './LiftProgressCard';
import { MacroRingsCard } from './MacroRingsCard';
import { MealCard } from './MealCard';
import { MemorySavedCard } from './MemorySavedCard';
import { MuscleVolumeCard } from './MuscleVolumeCard';
import { NextWorkoutCard } from './NextWorkoutCard';
import { TrendChartCard } from './TrendChartCard';

/** Where a card sits; only the cards that act use it. */
export type AiAssistantCardContext = {
  cardId: string;
  /** Null while the answer is still arriving. */
  messageId: string | null;
  /** The last thing the client did with this card. */
  lastAction: AiAssistantCardAction | null;
};

type CardComponent = React.ComponentType<{
  props: never;
  summary: string;
  context: AiAssistantCardContext;
}>;

/**
 * Every card the assistant can show, by "component@version": its validator
 * (from utils, so tests run without React Native) and its component. The
 * keys are what the app announces as ui_capabilities.
 */
export const AI_ASSISTANT_CARD_REGISTRY: Record<
  // The sources go with the text (AiAssistantSources), not as a card.
  Exclude<AiAssistantKnownUiKey, 'source_list@1'>,
  { validate: (value: unknown) => unknown; Component: CardComponent }
> = {
  'macro_rings@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['macro_rings@1'],
    Component: MacroRingsCard as CardComponent,
  },
  'meal_card@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['meal_card@1'],
    Component: MealCard as CardComponent,
  },
  'next_workout@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['next_workout@1'],
    Component: NextWorkoutCard as CardComponent,
  },
  'exercise_list@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['exercise_list@1'],
    Component: ExerciseListCard as CardComponent,
  },
  'trend_chart@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['trend_chart@1'],
    Component: TrendChartCard as CardComponent,
  },
  'memory_saved@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['memory_saved@1'],
    Component: MemorySavedCard as CardComponent,
  },
  'food_swap@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['food_swap@1'],
    Component: FoodSwapCard as CardComponent,
  },
  'daily_menu_choice@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['daily_menu_choice@1'],
    Component: DailyMenuChoiceCard as CardComponent,
  },
  'muscle_volume@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['muscle_volume@1'],
    Component: MuscleVolumeCard as CardComponent,
  },
  'lift_progress@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['lift_progress@1'],
    Component: LiftProgressCard as CardComponent,
  },
  'health_trend@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['health_trend@1'],
    Component: HealthTrendCard as CardComponent,
  },
};
