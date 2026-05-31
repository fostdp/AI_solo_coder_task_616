import {
  MultiphysicsState,
  SolverConfig,
  DEFAULT_SOLVER_CONFIG,
  FieldState,
} from './types';
import { FluidDynamicsSolver } from './fields/fluidDynamics';
import { ElectrochemistrySolver } from './fields/electrochemistry';
import { ThermochemistrySolver } from './fields/thermochemistry';
import { MaterialSolver } from './fields/material';
import { calculateCurrentEfficiency } from './fields/electrochemistry';

export class MultiphysicsCouplingSolver {
  private config: SolverConfig;
  private fluidSolver: FluidDynamicsSolver;
  private electrochemSolver: ElectrochemistrySolver;
  private thermochemSolver: ThermochemistrySolver;
  private materialSolver: MaterialSolver;

  constructor(config?: Partial<SolverConfig>) {
    this.config = { ...DEFAULT_SOLVER_CONFIG, ...config };
    this.fluidSolver = new FluidDynamicsSolver();
    this.electrochemSolver = new ElectrochemistrySolver();
    this.thermochemSolver = new ThermochemistrySolver();
    this.materialSolver = new MaterialSolver();
  }

  initializeState(
    initialCurrentDensity: number = 1.0,
    initialAluminaConcentration: number = 3.0
  ): MultiphysicsState {
    const fluidParams = this.fluidSolver.initialize();
    const electrochemParams = this.electrochemSolver.initialize();
    const thermochemParams = this.thermochemSolver.initialize();
    const materialParams = this.materialSolver.initialize();

    electrochemParams.currentDensity = initialCurrentDensity;
    electrochemParams.criticalCurrentDensity = this.electrochemSolver.calculateCriticalCurrent(
      initialAluminaConcentration
    );
    thermochemParams.aluminaConcentration = initialAluminaConcentration;

    const isAnodeEffect = this.electrochemSolver.checkAnodeEffect(
      electrochemParams.localCurrentDensity,
      electrochemParams.criticalCurrentDensity,
      fluidParams.bubbleCoverage
    );

    const cellVoltage = this.electrochemSolver.calculateCellVoltage(
      electrochemParams.currentDensity,
      electrochemParams.overpotential,
      isAnodeEffect,
      materialParams.anodeGap,
      thermochemParams.electrolyteConductivity,
      0
    );

    const powerDensity = electrochemParams.currentDensity * cellVoltage;
    const currentEff = calculateCurrentEfficiency(
      electrochemParams.currentDensity,
      thermochemParams.temperature,
      thermochemParams.aluminaConcentration
    );

    return {
      time: 0,
      fields: {
        fluidDynamics: fluidParams,
        electrochemistry: electrochemParams,
        thermochemistry: thermochemParams,
        material: materialParams,
      },
      derived: {
        cellVoltage,
        isAnodeEffect,
        anodeEffectDuration: 0,
        anodeEffectCount: 0,
        powerDensity,
        currentEfficiency: currentEff,
      },
      isRunning: false,
    };
  }

  step(state: MultiphysicsState, deltaTime: number): MultiphysicsState {
    if (!state.isRunning) {
      return state;
    }

    const newTime = state.time + deltaTime;
    const dt = this.config.couplingEnabled ? deltaTime : deltaTime;

    const coupledFields = this.buildCoupledFields(state);

    let newFluid = this.fluidSolver.step(
      state.fields.fluidDynamics,
      coupledFields,
      dt
    );

    let newElectrochem = this.electrochemSolver.step(
      { ...state.fields.electrochemistry },
      { ...coupledFields, fluidDynamics: newFluid },
      dt
    );

    const derivedForThermo = { isAnodeEffect: state.derived.isAnodeEffect ? 1 : 0 } as unknown as Record<string, number | number[]>;
    let newThermochem = this.thermochemSolver.step(
      state.fields.thermochemistry,
      { ...coupledFields, electrochemistry: newElectrochem, derived: derivedForThermo },
      dt
    );

    const isAnodeEffect = this.electrochemSolver.checkAnodeEffect(
      newElectrochem.localCurrentDensity,
      newElectrochem.criticalCurrentDensity,
      newFluid.bubbleCoverage
    );

    const derivedForMaterial = { isAnodeEffect: isAnodeEffect ? 1 : 0 } as unknown as Record<string, number | number[]>;
    let newMaterial = this.materialSolver.step(
      state.fields.material,
      { ...coupledFields, thermochemistry: newThermochem, electrochemistry: newElectrochem, derived: derivedForMaterial },
      dt
    );

    if (this.config.couplingEnabled) {
      for (let i = 0; i < this.config.maxIterations; i++) {
        const iterCoupledFields = {
          fluidDynamics: newFluid,
          electrochemistry: newElectrochem,
          thermochemistry: newThermochem,
          material: newMaterial,
        };

        const iterFluid = this.fluidSolver.step(newFluid, iterCoupledFields, dt * 0.1);
        const iterElectrochem = this.electrochemSolver.step(newElectrochem, { ...iterCoupledFields, fluidDynamics: iterFluid }, dt * 0.1);
        const iterThermochem = this.thermochemSolver.step(newThermochem, { ...iterCoupledFields, electrochemistry: iterElectrochem }, dt * 0.1);
        const iterMaterial = this.materialSolver.step(newMaterial, { ...iterCoupledFields, thermochemistry: iterThermochem }, dt * 0.1);

        const convergence = this.calculateConvergence(
          { fluidDynamics: newFluid, electrochemistry: newElectrochem, thermochemistry: newThermochem, material: newMaterial },
          { fluidDynamics: iterFluid, electrochemistry: iterElectrochem, thermochemistry: iterThermochem, material: iterMaterial }
        );

        newFluid = iterFluid;
        newElectrochem = iterElectrochem;
        newThermochem = iterThermochem;
        newMaterial = iterMaterial;

        if (convergence < this.config.convergenceTolerance) {
          break;
        }
      }
    }

    const cellVoltage = this.electrochemSolver.calculateCellVoltage(
      newElectrochem.currentDensity,
      newElectrochem.overpotential,
      isAnodeEffect,
      newMaterial.anodeGap,
      newThermochem.electrolyteConductivity,
      newTime
    );

    const effectDuration = isAnodeEffect
      ? state.derived.anodeEffectDuration + deltaTime
      : 0;
    const effectCount = isAnodeEffect && !state.derived.isAnodeEffect
      ? state.derived.anodeEffectCount + 1
      : state.derived.anodeEffectCount;

    const powerDensity = newElectrochem.currentDensity * cellVoltage;
    const currentEff = calculateCurrentEfficiency(
      newElectrochem.currentDensity,
      newThermochem.temperature,
      newThermochem.aluminaConcentration
    );

    return {
      time: newTime,
      fields: {
        fluidDynamics: newFluid,
        electrochemistry: newElectrochem,
        thermochemistry: newThermochem,
        material: newMaterial,
      },
      derived: {
        cellVoltage,
        isAnodeEffect,
        anodeEffectDuration: effectDuration,
        anodeEffectCount: effectCount,
        powerDensity,
        currentEfficiency: currentEff,
      },
      isRunning: state.isRunning,
    };
  }

  private buildCoupledFields(
    state: MultiphysicsState
  ): Record<string, FieldState['parameters']> {
    return {
      fluidDynamics: state.fields.fluidDynamics,
      electrochemistry: state.fields.electrochemistry,
      thermochemistry: state.fields.thermochemistry,
      material: state.fields.material,
    };
  }

  private calculateConvergence(
    oldFields: Record<string, Record<string, number | number[] | boolean>>,
    newFields: Record<string, Record<string, number | number[] | boolean>>
  ): number {
    let maxDiff = 0;

    for (const fieldName of Object.keys(oldFields)) {
      const oldField = oldFields[fieldName];
      const newField = newFields[fieldName];

      if (typeof oldField === 'object' && typeof newField === 'object') {
        for (const key of Object.keys(oldField)) {
          const oldVal = oldField[key];
          const newVal = newField[key];

          if (typeof oldVal === 'number' && typeof newVal === 'number') {
            const diff = Math.abs(newVal - oldVal) / (Math.abs(oldVal) + 1e-10);
            maxDiff = Math.max(maxDiff, diff);
          }
        }
      }
    }

    return maxDiff;
  }

  setCurrentDensity(state: MultiphysicsState, currentDensity: number): MultiphysicsState {
    return {
      ...state,
      fields: {
        ...state.fields,
        electrochemistry: {
          ...state.fields.electrochemistry,
          currentDensity,
        },
      },
    };
  }

  setAluminaConcentration(state: MultiphysicsState, concentration: number): MultiphysicsState {
    return {
      ...state,
      fields: {
        ...state.fields,
        thermochemistry: {
          ...state.fields.thermochemistry,
          aluminaConcentration: Math.min(Math.max(concentration, 1.0), 5.0),
        },
      },
    };
  }

  setRunning(state: MultiphysicsState, isRunning: boolean): MultiphysicsState {
    return { ...state, isRunning };
  }

  resetAnodeGap(state: MultiphysicsState): MultiphysicsState {
    return {
      ...state,
      fields: {
        ...state.fields,
        material: {
          ...state.fields.material,
          anodeGap: 0.15,
        },
      },
    };
  }
}

export function createMultiphysicsState(
  currentDensity: number = 1.0,
  aluminaConcentration: number = 3.0
): MultiphysicsState {
  const solver = new MultiphysicsCouplingSolver();
  return solver.initializeState(currentDensity, aluminaConcentration);
}

export default MultiphysicsCouplingSolver;
