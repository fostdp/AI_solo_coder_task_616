export interface FieldState {
  name: string;
  parameters: Record<string, number | number[] | boolean>;
}

export interface FluidDynamicsState extends FieldState {
  name: 'fluidDynamics';
  parameters: {
    bubbleCoverage: number;
    bubbleSizeDistribution: number[];
    bubbleVelocity: number;
    turbulenceIntensity: number;
    viscosity: number;
  };
}

export interface ElectrochemistryState extends FieldState {
  name: 'electrochemistry';
  parameters: {
    currentDensity: number;
    criticalCurrentDensity: number;
    localCurrentDensity: number;
    overpotential: number;
    exchangeCurrentDensity: number;
  };
}

export interface ThermochemistryState extends FieldState {
  name: 'thermochemistry';
  parameters: {
    temperature: number;
    aluminaConcentration: number;
    electrolyteConductivity: number;
    anodeConsumptionRate: number;
    bathComposition: number[];
  };
}

export interface MaterialState extends FieldState {
  name: 'material';
  parameters: {
    anodeGap: number;
    anodeSurfaceRoughness: number;
    cathodePosition: number;
    bathDepth: number;
  };
}

export type PhysicsFieldState =
  | FluidDynamicsState
  | ElectrochemistryState
  | ThermochemistryState
  | MaterialState;

export interface MultiphysicsState {
  time: number;
  fields: {
    fluidDynamics: FluidDynamicsState['parameters'];
    electrochemistry: ElectrochemistryState['parameters'];
    thermochemistry: ThermochemistryState['parameters'];
    material: MaterialState['parameters'];
  };
  derived: {
    cellVoltage: number;
    isAnodeEffect: boolean;
    anodeEffectDuration: number;
    anodeEffectCount: number;
    powerDensity: number;
    currentEfficiency: number;
  };
  isRunning: boolean;
}

export interface FieldCoupling {
  source: string;
  target: string;
  strength: number;
  function: (source: number, target: number) => number;
}

export interface SolverConfig {
  timeStep: number;
  maxIterations: number;
  convergenceTolerance: number;
  couplingEnabled: boolean;
}

export const DEFAULT_SOLVER_CONFIG: SolverConfig = {
  timeStep: 16,
  maxIterations: 10,
  convergenceTolerance: 1e-6,
  couplingEnabled: true,
};

export interface FieldSolver<T extends FieldState> {
  initialize(): T['parameters'];
  step(
    currentParams: T['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>,
    deltaTime: number
  ): T['parameters'];
  getDerivatives(
    params: T['parameters'],
    coupledFields: Record<string, Record<string, number | number[] | boolean>>
  ): Record<string, number>;
}
