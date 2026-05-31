import { SimulationState } from '../types';

const CRITICAL_FACTOR_K = 0.18;
const CRITICAL_FACTOR_B = 0.25;
const BASE_VOLTAGE = 4.2;
const RESISTANCE = 0.15;
const ANODE_EFFECT_VOLTAGE_MIN = 25;
const ANODE_EFFECT_VOLTAGE_MAX = 45;
const ANODE_EFFECT_BUBBLE_THRESHOLD = 0.85;
const POSITIVE_FEEDBACK_GAIN = 0.5;
const RESPONSE_RATE = 0.0008;
const ANODE_CONSUMPTION_RATE = 0.00000002;
const INITIAL_ANODE_GAP = 0.15;

export function calculateCriticalCurrentDensity(
  aluminaConcentration: number
): number {
  return CRITICAL_FACTOR_K * aluminaConcentration + CRITICAL_FACTOR_B;
}

export function calculateEffectiveCurrentDensity(
  baseCurrentDensity: number,
  bubbleCoverage: number
): number {
  const effectiveArea = 1 - bubbleCoverage * 0.7;
  return baseCurrentDensity / Math.max(effectiveArea, 0.1);
}

export function calculateBubbleCoverage(
  baseCurrentDensity: number,
  criticalCurrentDensity: number,
  bubbleCoverage: number,
  time: number,
  deltaTime: number
): number {
  const effectiveJ = calculateEffectiveCurrentDensity(baseCurrentDensity, bubbleCoverage);
  const ratio = Math.min(effectiveJ / criticalCurrentDensity, 2.0);
  const targetCoverage = 0.1 + 0.8 * ratio;
  const feedbackAcceleration = POSITIVE_FEEDBACK_GAIN * bubbleCoverage * (ratio - 1);
  const responseRate = RESPONSE_RATE * deltaTime;
  let newCoverage = bubbleCoverage + (targetCoverage - bubbleCoverage) * responseRate;
  newCoverage += Math.max(0, feedbackAcceleration) * responseRate;
  const fluctuation = Math.sin(time * 0.003) * 0.02;
  return Math.min(Math.max(newCoverage + fluctuation, 0.05), 0.97);
}

export function calculateCellVoltage(
  currentDensity: number,
  isAnodeEffect: boolean,
  anodeGap: number,
  time: number
): number {
  const gapFactor = 1 + (anodeGap - INITIAL_ANODE_GAP) * 2;
  if (isAnodeEffect) {
    const baseVoltage =
      ANODE_EFFECT_VOLTAGE_MIN +
      Math.random() * (ANODE_EFFECT_VOLTAGE_MAX - ANODE_EFFECT_VOLTAGE_MIN);
    const fluctuation = Math.sin(time * 0.01) * 3;
    return baseVoltage + fluctuation;
  }
  return (BASE_VOLTAGE + currentDensity * RESISTANCE) * gapFactor;
}

export function checkAnodeEffect(
  currentDensity: number,
  criticalCurrentDensity: number,
  bubbleCoverage: number
): boolean {
  const effectiveJ = calculateEffectiveCurrentDensity(currentDensity, bubbleCoverage);
  return (
    effectiveJ > criticalCurrentDensity &&
    bubbleCoverage > ANODE_EFFECT_BUBBLE_THRESHOLD
  );
}

export function calculateAnodeConsumption(
  currentDensity: number,
  isAnodeEffect: boolean,
  deltaTime: number
): number {
  const effectMultiplier = isAnodeEffect ? 1.5 : 1;
  const deltaSeconds = deltaTime / 1000;
  return currentDensity * ANODE_CONSUMPTION_RATE * effectMultiplier * deltaSeconds;
}

export function updateSimulationState(
  state: SimulationState,
  deltaTime: number
): SimulationState {
  if (!state.isRunning) {
    return state;
  }

  const newTime = state.time + deltaTime;
  const criticalCurrentDensity = calculateCriticalCurrentDensity(
    state.aluminaConcentration
  );
  const bubbleCoverage = calculateBubbleCoverage(
    state.currentDensity,
    criticalCurrentDensity,
    state.bubbleCoverage,
    newTime,
    deltaTime
  );
  const isAnodeEffect = checkAnodeEffect(
    state.currentDensity,
    criticalCurrentDensity,
    bubbleCoverage
  );
  const anodeConsumption = calculateAnodeConsumption(
    state.currentDensity,
    isAnodeEffect,
    deltaTime
  );
  const newAnodeGap = Math.min((state.anodeGap || INITIAL_ANODE_GAP) + anodeConsumption, 0.35);
  const cellVoltage = calculateCellVoltage(
    state.currentDensity,
    isAnodeEffect,
    newAnodeGap,
    newTime
  );
  const effectDuration = isAnodeEffect
    ? (state.anodeEffectDuration || 0) + deltaTime
    : 0;
  const effectCount = isAnodeEffect && !state.isAnodeEffect
    ? (state.anodeEffectCount || 0) + 1
    : (state.anodeEffectCount || 0);

  return {
    ...state,
    time: newTime,
    criticalCurrentDensity,
    bubbleCoverage,
    isAnodeEffect,
    anodeGap: newAnodeGap,
    cellVoltage,
    anodeEffectDuration: effectDuration,
    anodeEffectCount: effectCount,
  };
}

export { INITIAL_ANODE_GAP };
