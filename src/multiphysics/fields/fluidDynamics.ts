import { FluidDynamicsState, FieldSolver } from '../types';

const BUBBLE_NUCLEATION_RATE = 0.0012;
const BUBBLE_COALESCENCE_RATE = 0.0008;
const BUBBLE_DETACHMENT_THRESHOLD = 0.05;
const POSITIVE_FEEDBACK_GAIN = 0.6;
const TURBULENCE_BASE = 0.15;
const VISCOSITY_BASE = 1.2e-3;

export class FluidDynamicsSolver implements FieldSolver<FluidDynamicsState> {
  initialize(): FluidDynamicsState['parameters'] {
    return {
      bubbleCoverage: 0.1,
      bubbleSizeDistribution: [0.001, 0.003, 0.005],
      bubbleVelocity: 0.02,
      turbulenceIntensity: TURBULENCE_BASE,
      viscosity: VISCOSITY_BASE,
    };
  }

  step(
    currentParams: FluidDynamicsState['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>,
    deltaTime: number
  ): FluidDynamicsState['parameters'] {
    const derivatives = this.getDerivatives(currentParams, coupledFields);
    const dt = deltaTime / 1000;

    let newCoverage = currentParams.bubbleCoverage + derivatives.dCoverage_dt * dt;
    newCoverage = Math.min(Math.max(newCoverage, 0.05), 0.97);

    const electrochem = coupledFields.electrochemistry as Record<string, number>;
    const thermochem = coupledFields.thermochemistry as Record<string, number>;
    
    const localCurrent = electrochem?.localCurrentDensity || 1.0;
    const criticalCurrent = electrochem?.criticalCurrentDensity || 0.5;
    const currentRatio = Math.min(localCurrent / criticalCurrent, 2.5);

    const feedbackAcceleration = POSITIVE_FEEDBACK_GAIN * newCoverage * Math.max(0, currentRatio - 1);
    newCoverage += feedbackAcceleration * dt * 0.5;
    newCoverage = Math.min(Math.max(newCoverage, 0.05), 0.97);

    const newTurbulence = TURBULENCE_BASE * (1 + 0.8 * newCoverage);
    const tempFactor = (thermochem?.temperature || 960 - 960) / 100;
    const newViscosity = VISCOSITY_BASE * (1 - 0.3 * tempFactor);

    const avgBubbleSize = 0.003 * (1 + 0.5 * newCoverage);
    const newSizeDistribution = [
      avgBubbleSize * 0.3,
      avgBubbleSize,
      avgBubbleSize * 2.0,
    ];

    const reynoldsNumber = (newCoverage * avgBubbleSize * 0.5) / newViscosity;
    const newVelocity = 0.02 * (1 + 0.3 * Math.log10(Math.max(reynoldsNumber, 1)));

    return {
      bubbleCoverage: newCoverage,
      bubbleSizeDistribution: newSizeDistribution,
      bubbleVelocity: newVelocity,
      turbulenceIntensity: newTurbulence,
      viscosity: newViscosity,
    };
  }

  getDerivatives(
    params: FluidDynamicsState['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>
  ): Record<string, number> {
    const electrochem = coupledFields.electrochemistry as Record<string, number>;
    const thermochem = coupledFields.thermochemistry as Record<string, number>;

    const localCurrent = electrochem?.localCurrentDensity || 1.0;
    const aluminaConc = thermochem?.aluminaConcentration || 3.0;

    const nucleation = BUBBLE_NUCLEATION_RATE * Math.pow(localCurrent, 1.5);
    const detachment = BUBBLE_DETACHMENT_THRESHOLD * (1 - 0.3 * aluminaConc);
    const coalescence = BUBBLE_COALESCENCE_RATE * params.bubbleCoverage;

    const dCoverage_dt = nucleation - detachment + coalescence * 0.5;

    return {
      dCoverage_dt,
      dVelocity_dt: 0.001 * localCurrent,
      dTurbulence_dt: 0.01 * dCoverage_dt,
    };
  }

  calculateEffectiveElectrodeArea(bubbleCoverage: number): number {
    const coverageFactor = 0.75 * bubbleCoverage + 0.25 * Math.pow(bubbleCoverage, 2);
    return Math.max(1 - coverageFactor, 0.05);
  }

  calculateBubbleResistance(
    bubbleCoverage: number,
    viscosity: number,
    bubbleSize: number
  ): number {
    const filmThickness = bubbleSize * 0.1;
    return viscosity * filmThickness / Math.pow(1 - bubbleCoverage, 3);
  }
}

export function calculateBubbleCoverageFromCurrent(
  currentDensity: number,
  criticalCurrent: number,
  aluminaConcentration: number,
  time: number
): number {
  const ratio = Math.min(currentDensity / criticalCurrent, 2.0);
  const baseCoverage = 0.08 + 0.75 * ratio;
  const aluminaFactor = 1 - 0.15 * (aluminaConcentration - 3) / 2;
  const fluctuation = Math.sin(time * 0.003) * 0.02;
  return Math.min(Math.max(baseCoverage * aluminaFactor + fluctuation, 0.05), 0.95);
}

export function calculateMassTransferCoefficient(
  turbulenceIntensity: number,
  bubbleVelocity: number,
  diffusionCoefficient: number = 1e-9
): number {
  const schmidtNumber = 1e-3 / diffusionCoefficient;
  const reynoldsNumber = bubbleVelocity * 0.01 / 1e-6;
  const sherwoodNumber = 0.62 * Math.pow(reynoldsNumber, 0.5) * Math.pow(schmidtNumber, 1/3);
  return sherwoodNumber * diffusionCoefficient / 0.01 * (1 + turbulenceIntensity);
}
