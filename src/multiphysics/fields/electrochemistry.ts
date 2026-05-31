import { ElectrochemistryState, FieldSolver } from '../types';

const CRITICAL_FACTOR_K = 0.18;
const CRITICAL_FACTOR_B = 0.25;
const EXCHANGE_CURRENT_DENSITY = 0.01;
const TRANSFER_COEFFICIENT = 0.5;
const FARADAY_CONSTANT = 96485;
const GAS_CONSTANT = 8.314;
const REFERENCE_TEMPERATURE = 1233;
const TAFEL_SLOPE = 0.12;

export class ElectrochemistrySolver implements FieldSolver<ElectrochemistryState> {
  initialize(): ElectrochemistryState['parameters'] {
    return {
      currentDensity: 1.0,
      criticalCurrentDensity: 0.79,
      localCurrentDensity: 1.0,
      overpotential: 0.3,
      exchangeCurrentDensity: EXCHANGE_CURRENT_DENSITY,
    };
  }

  step(
    currentParams: ElectrochemistryState['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>,
    deltaTime: number
  ): ElectrochemistryState['parameters'] {
    const fluidDynamics = coupledFields.fluidDynamics as Record<string, number>;
    const thermochemistry = coupledFields.thermochemistry as Record<string, number>;

    const bubbleCoverage = fluidDynamics?.bubbleCoverage || 0.1;
    const aluminaConcentration = thermochemistry?.aluminaConcentration || 3.0;
    const temperature = thermochemistry?.temperature || REFERENCE_TEMPERATURE;

    const effectiveArea = this.calculateEffectiveArea(bubbleCoverage);
    const localCurrentDensity = currentParams.currentDensity / Math.max(effectiveArea, 0.05);

    const criticalCurrentDensity = this.calculateCriticalCurrent(aluminaConcentration, temperature);

    const tempFactor = (temperature - REFERENCE_TEMPERATURE) / 100;
    const exchangeCurrent = EXCHANGE_CURRENT_DENSITY * Math.exp(0.1 * tempFactor);

    const overpotential = this.calculateOverpotential(
      localCurrentDensity,
      exchangeCurrent,
      temperature
    );

    return {
      currentDensity: currentParams.currentDensity,
      criticalCurrentDensity,
      localCurrentDensity,
      overpotential,
      exchangeCurrentDensity: exchangeCurrent,
    };
  }

  getDerivatives(
    params: ElectrochemistryState['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>
  ): Record<string, number> {
    const fluidDynamics = coupledFields.fluidDynamics as Record<string, number>;
    const bubbleCoverage = fluidDynamics?.bubbleCoverage || 0.1;

    const dLocalCurrent_dt = params.currentDensity * 0.01 * (bubbleCoverage - 0.5);

    return {
      dLocalCurrent_dt,
    };
  }

  calculateEffectiveArea(bubbleCoverage: number): number {
    const linearTerm = 0.7 * bubbleCoverage;
    const quadraticTerm = 0.3 * Math.pow(bubbleCoverage, 2);
    return Math.max(1 - (linearTerm + quadraticTerm), 0.05);
  }

  calculateCriticalCurrent(
    aluminaConcentration: number,
    temperature: number = REFERENCE_TEMPERATURE
  ): number {
    const baseCritical = CRITICAL_FACTOR_K * aluminaConcentration + CRITICAL_FACTOR_B;
    const tempFactor = 1 + 0.001 * (temperature - REFERENCE_TEMPERATURE);
    return baseCritical * tempFactor;
  }

  calculateOverpotential(
    currentDensity: number,
    exchangeCurrent: number,
    temperature: number
  ): number {
    if (currentDensity <= 0) return 0;

    const ratio = currentDensity / exchangeCurrent;

    if (ratio > 10) {
      return TAFEL_SLOPE * Math.log10(ratio);
    }

    const rtOverNF = (GAS_CONSTANT * temperature) / (TRANSFER_COEFFICIENT * FARADAY_CONSTANT);
    return rtOverNF * Math.asinh(ratio / 2);
  }

  checkAnodeEffect(
    localCurrentDensity: number,
    criticalCurrentDensity: number,
    bubbleCoverage: number
  ): boolean {
    const currentRatio = localCurrentDensity / criticalCurrentDensity;
    const coverageThreshold = bubbleCoverage > 0.85;

    return currentRatio > 1.0 && coverageThreshold;
  }

  calculateCellVoltage(
    currentDensity: number,
    overpotential: number,
    isAnodeEffect: boolean,
    anodeGap: number,
    bathConductivity: number,
    time: number
  ): number {
    const THERMODYNAMIC_VOLTAGE = 1.2;
    const IR_DROP_FACTOR = 0.8;
    const ANODE_EFFECT_VOLTAGE_MIN = 25;
    const ANODE_EFFECT_VOLTAGE_MAX = 45;

    if (isAnodeEffect) {
      const baseVoltage =
        ANODE_EFFECT_VOLTAGE_MIN +
        Math.random() * (ANODE_EFFECT_VOLTAGE_MAX - ANODE_EFFECT_VOLTAGE_MIN);
      const fluctuation = Math.sin(time * 0.01) * 3;
      return baseVoltage + fluctuation;
    }

    const irDrop = currentDensity * anodeGap / bathConductivity * IR_DROP_FACTOR;
    const cathodeOverpotential = 0.15;
    const bubbleOverpotential = 0.05;

    return THERMODYNAMIC_VOLTAGE + overpotential + cathodeOverpotential + irDrop + bubbleOverpotential;
  }
}

export function calculateButlerVolmer(
  overpotential: number,
  exchangeCurrent: number,
  temperature: number,
  alpha: number = TRANSFER_COEFFICIENT
): number {
  const f = FARADAY_CONSTANT / (GAS_CONSTANT * temperature);
  const anodicTerm = exchangeCurrent * Math.exp(alpha * f * overpotential);
  const cathodicTerm = exchangeCurrent * Math.exp(-(1 - alpha) * f * overpotential);
  return anodicTerm - cathodicTerm;
}

export function calculateCurrentEfficiency(
  currentDensity: number,
  temperature: number,
  aluminaConcentration: number
): number {
  const baseEfficiency = 0.92;
  const currentFactor = Math.max(0, 1 - 0.05 * (currentDensity - 1.0));
  const tempFactor = Math.max(0, 1 - 0.002 * (temperature - 1233));
  const aluminaFactor = aluminaConcentration >= 2 ? 1.0 : 0.8 + 0.1 * aluminaConcentration;

  return Math.min(baseEfficiency * currentFactor * tempFactor * aluminaFactor, 0.98);
}

export { CRITICAL_FACTOR_K, CRITICAL_FACTOR_B, REFERENCE_TEMPERATURE };
