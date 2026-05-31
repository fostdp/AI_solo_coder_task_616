import { ThermochemistryState, FieldSolver } from '../types';
import { REFERENCE_TEMPERATURE } from './electrochemistry';

const BASE_CONDUCTIVITY = 2.3;
const ALUMINA_CONDUCTIVITY_FACTOR = -0.08;
const TEMPERATURE_CONDUCTIVITY_FACTOR = 0.015;
const ANODE_CONSUMPTION_BASE = 0.000000015;
const CRYOLITE_RATIO_DEFAULT = 2.2;
const ALF3_EFFECT_FACTOR = 0.05;

const MOLAR_MASS_AL = 26.98;
const MOLAR_MASS_AL2O3 = 101.96;
const MOLAR_MASS_C = 12.01;
const FARADAY_CONSTANT = 96485;
const ELECTRONS_PER_AL = 3;

export class ThermochemistrySolver implements FieldSolver<ThermochemistryState> {
  initialize(): ThermochemistryState['parameters'] {
    return {
      temperature: REFERENCE_TEMPERATURE,
      aluminaConcentration: 3.0,
      electrolyteConductivity: BASE_CONDUCTIVITY,
      anodeConsumptionRate: ANODE_CONSUMPTION_BASE,
      bathComposition: [CRYOLITE_RATIO_DEFAULT, 0.05, 0.04, 0.02],
    };
  }

  step(
    currentParams: ThermochemistryState['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>,
    deltaTime: number
  ): ThermochemistryState['parameters'] {
    const electrochemistry = coupledFields.electrochemistry as Record<string, number>;
    const material = coupledFields.material as Record<string, number>;

    const currentDensity = electrochemistry?.currentDensity || 1.0;
    const localCurrentDensity = electrochemistry?.localCurrentDensity || 1.0;
    const isAnodeEffect = ((coupledFields.derived as Record<string, number>)?.isAnodeEffect || 0) === 1;

    const conductivity = this.calculateConductivity(
      currentParams.aluminaConcentration,
      currentParams.temperature,
      currentParams.bathComposition
    );

    const consumptionRate = this.calculateAnodeConsumptionRate(
      currentDensity,
      localCurrentDensity,
      currentParams.temperature,
      currentParams.aluminaConcentration,
      isAnodeEffect,
      currentParams.bathComposition
    );

    const jouleHeating = Math.pow(currentDensity, 2) / conductivity * 0.001;
    const coolingRate = 0.0005 * (currentParams.temperature - REFERENCE_TEMPERATURE);
    const newTemperature = currentParams.temperature + (jouleHeating - coolingRate) * (deltaTime / 1000);
    const clampedTemperature = Math.min(Math.max(newTemperature, 1183), 1283);

    const currentEfficiency = this.calculateCurrentEfficiency(
      currentDensity,
      clampedTemperature,
      currentParams.aluminaConcentration
    );

    const aluminaConsumption = this.calculateAluminaConsumption(
      currentDensity,
      currentEfficiency,
      deltaTime
    );

    let newAluminaConcentration = currentParams.aluminaConcentration - aluminaConsumption * 0.001;
    newAluminaConcentration = Math.min(Math.max(newAluminaConcentration, 1.0), 5.0);

    return {
      temperature: clampedTemperature,
      aluminaConcentration: newAluminaConcentration,
      electrolyteConductivity: conductivity,
      anodeConsumptionRate: consumptionRate,
      bathComposition: currentParams.bathComposition,
    };
  }

  getDerivatives(
    params: ThermochemistryState['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>
  ): Record<string, number> {
    const electrochemistry = coupledFields.electrochemistry as Record<string, number>;
    const currentDensity = electrochemistry?.currentDensity || 1.0;

    const dConductivity_dt = -ALUMINA_CONDUCTIVITY_FACTOR * 0.001 * currentDensity;

    return {
      dTemperature_dt: 0.01 * currentDensity,
      dConductivity_dt,
    };
  }

  calculateConductivity(
    aluminaConcentration: number,
    temperature: number,
    bathComposition: number[]
  ): number {
    const cryoliteRatio = bathComposition[0] || CRYOLITE_RATIO_DEFAULT;
    const alf3Content = bathComposition[1] || 0.05;
    const caf2Content = bathComposition[2] || 0.04;

    const crFactor = 1 + 0.08 * (cryoliteRatio - 2.2);
    const alf3Factor = 1 - ALF3_EFFECT_FACTOR * alf3Content;
    const caf2Factor = 1 - 0.03 * caf2Content;

    const aluminaFactor = 1 + ALUMINA_CONDUCTIVITY_FACTOR * (aluminaConcentration - 3.0);
    const tempFactor = 1 + TEMPERATURE_CONDUCTIVITY_FACTOR * (temperature - REFERENCE_TEMPERATURE);

    return BASE_CONDUCTIVITY * crFactor * alf3Factor * caf2Factor * aluminaFactor * tempFactor;
  }

  calculateAnodeConsumptionRate(
    currentDensity: number,
    localCurrentDensity: number,
    temperature: number,
    aluminaConcentration: number,
    isAnodeEffect: boolean,
    bathComposition: number[]
  ): number {
    const faradayConsumption = (MOLAR_MASS_C * currentDensity) / (4 * FARADAY_CONSTANT);

    const tempFactor = Math.exp(-0.1 * (REFERENCE_TEMPERATURE - temperature) / 100);
    const aluminaFactor = aluminaConcentration < 2.0
      ? 1 + 0.3 * (2.0 - aluminaConcentration)
      : 1.0;

    const cryoliteRatio = bathComposition[0] || CRYOLITE_RATIO_DEFAULT;
    const crFactor = 1 + 0.05 * Math.abs(cryoliteRatio - 2.2);

    const effectMultiplier = isAnodeEffect ? 2.0 : 1.0;

    const localCurrentFactor = 1 + 0.15 * (localCurrentDensity / currentDensity - 1);

    const baseRate = faradayConsumption * tempFactor * aluminaFactor * crFactor * localCurrentFactor;
    return baseRate * effectMultiplier;
  }

  calculateCurrentEfficiency(
    currentDensity: number,
    temperature: number,
    aluminaConcentration: number
  ): number {
    const baseEfficiency = 0.92;
    const currentFactor = Math.max(0.8, 1 - 0.05 * (currentDensity - 1.0));
    const tempFactor = Math.max(0.85, 1 - 0.002 * Math.abs(temperature - 1233));
    const aluminaFactor = aluminaConcentration >= 2
      ? 1.0
      : 0.8 + 0.1 * aluminaConcentration;

    return Math.min(baseEfficiency * currentFactor * tempFactor * aluminaFactor, 0.98);
  }

  calculateAluminaConsumption(
    currentDensity: number,
    currentEfficiency: number,
    deltaTime: number
  ): number {
    const deltaSeconds = deltaTime / 1000;
    const molesElectrons = currentDensity * deltaSeconds * currentEfficiency / FARADAY_CONSTANT;
    const molesAl2O3 = molesElectrons / (2 * ELECTRONS_PER_AL);
    return molesAl2O3 * MOLAR_MASS_AL2O3 * 1000;
  }

  calculateEquilibriumPotential(
    temperature: number,
    aluminaActivity: number = 0.5
  ): number {
    const deltaH = -1699000;
    const deltaS = -430;
    const deltaG = deltaH - temperature * deltaS;

    const rtOverNF = (8.314 * temperature) / (12 * FARADAY_CONSTANT);
    const activityTerm = rtOverNF * Math.log(1 / Math.pow(aluminaActivity, 2));

    return -deltaG / (12 * FARADAY_CONSTANT) + activityTerm;
  }
}

export function calculateBathLiquidusTemperature(
  cryoliteRatio: number,
  aluminaConcentration: number
): number {
  const baseTemp = 1010;
  const crEffect = -30 * (cryoliteRatio - 3.0);
  const aluminaEffect = -6 * aluminaConcentration;
  return baseTemp + crEffect + aluminaEffect + 273.15;
}

export function calculateViscosity(
  temperature: number,
  aluminaConcentration: number,
  cryoliteRatio: number
): number {
  const baseViscosity = 0.0025;
  const tempFactor = Math.exp(1500 * (1 / temperature - 1 / 1233));
  const aluminaFactor = 1 + 0.1 * (aluminaConcentration - 3.0);
  const crFactor = 1 + 0.05 * (cryoliteRatio - 2.2);
  return baseViscosity * tempFactor * aluminaFactor * crFactor;
}

export {
  BASE_CONDUCTIVITY,
  ANODE_CONSUMPTION_BASE,
  CRYOLITE_RATIO_DEFAULT,
};
