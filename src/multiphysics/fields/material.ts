import { MaterialState, FieldSolver } from '../types';

const INITIAL_ANODE_GAP = 0.15;
const MIN_ANODE_GAP = 0.05;
const MAX_ANODE_GAP = 0.35;
const SURFACE_ROUGHNESS_BASE = 0.0005;
const BATH_DEPTH_DEFAULT = 0.2;

export class MaterialSolver implements FieldSolver<MaterialState> {
  initialize(): MaterialState['parameters'] {
    return {
      anodeGap: INITIAL_ANODE_GAP,
      anodeSurfaceRoughness: SURFACE_ROUGHNESS_BASE,
      cathodePosition: 0.0,
      bathDepth: BATH_DEPTH_DEFAULT,
    };
  }

  step(
    currentParams: MaterialState['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>,
    deltaTime: number
  ): MaterialState['parameters'] {
    const thermochemistry = coupledFields.thermochemistry as Record<string, number>;
    const electrochemistry = coupledFields.electrochemistry as Record<string, number>;
    const derived = coupledFields.derived as Record<string, number>;

    const consumptionRate = thermochemistry?.anodeConsumptionRate || 0;
    const isAnodeEffect = (derived?.isAnodeEffect || 0) === 1;
    const localCurrentDensity = electrochemistry?.localCurrentDensity || 1.0;

    const dt = deltaTime / 1000;
    const consumption = consumptionRate * dt;

    let newAnodeGap = currentParams.anodeGap + consumption;
    newAnodeGap = Math.min(Math.max(newAnodeGap, MIN_ANODE_GAP), MAX_ANODE_GAP);

    const roughnessFactor = isAnodeEffect ? 1.5 : 1.0;
    const currentFactor = 1 + 0.1 * (localCurrentDensity - 1.0);
    const newRoughness = SURFACE_ROUGHNESS_BASE * roughnessFactor * currentFactor;

    return {
      anodeGap: newAnodeGap,
      anodeSurfaceRoughness: newRoughness,
      cathodePosition: currentParams.cathodePosition,
      bathDepth: currentParams.bathDepth,
    };
  }

  getDerivatives(
    params: MaterialState['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>
  ): Record<string, number> {
    const thermochemistry = coupledFields.thermochemistry as Record<string, number>;
    const dGap_dt = thermochemistry?.anodeConsumptionRate || 0;

    return {
      dGap_dt,
    };
  }

  calculateAnodeEffectiveArea(
    anodeGap: number,
    surfaceRoughness: number,
    bubbleCoverage: number
  ): number {
    const gapFactor = 1 + 0.1 * (anodeGap - INITIAL_ANODE_GAP);
    const roughnessFactor = 1 + 0.5 * surfaceRoughness / SURFACE_ROUGHNESS_BASE;
    const bubbleFactor = 1 - bubbleCoverage * 0.7;

    return gapFactor * roughnessFactor * Math.max(bubbleFactor, 0.1);
  }

  calculateHydrodynamicDrag(
    anodeGap: number,
    bathDepth: number,
    viscosity: number,
    velocity: number
  ): number {
    const gapRatio = anodeGap / bathDepth;
    const reynoldsNumber = velocity * anodeGap / viscosity;

    if (reynoldsNumber < 1000) {
      return 12 * viscosity * velocity / (anodeGap * gapRatio);
    } else {
      return 0.07 * Math.pow(reynoldsNumber, -0.2) * velocity * velocity / anodeGap;
    }
  }

  calculateContactResistance(
    surfaceRoughness: number,
    contactPressure: number = 1e5
  ): number {
    const resistivity = 1.4e-5;
    const contactArea = 1 / (1 + surfaceRoughness / 1e-6);
    return resistivity * Math.sqrt(surfaceRoughness / contactPressure) / contactArea;
  }
}

export {
  INITIAL_ANODE_GAP,
  MIN_ANODE_GAP,
  MAX_ANODE_GAP,
  SURFACE_ROUGHNESS_BASE,
  BATH_DEPTH_DEFAULT,
};
