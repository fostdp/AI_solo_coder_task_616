export * from './types';
export * from './MultiphysicsSolver';
export * from './fields/fluidDynamics';
export * from './fields/electrochemistry';
export * from './fields/thermochemistry';
export * from './fields/material';

import { MultiphysicsCouplingSolver } from './MultiphysicsSolver';
import {
  MultiphysicsState,
  FluidDynamicsState,
  ElectrochemistryState,
  ThermochemistryState,
  MaterialState,
} from './types';

export type {
  MultiphysicsState,
  FluidDynamicsState,
  ElectrochemistryState,
  ThermochemistryState,
  MaterialState,
};

export const createMultiphysicsSolver = () => new MultiphysicsCouplingSolver();

export function getBubbleCoverage(state: MultiphysicsState): number {
  return state.fields.fluidDynamics.bubbleCoverage;
}

export function getCurrentDensity(state: MultiphysicsState): number {
  return state.fields.electrochemistry.currentDensity;
}

export function getLocalCurrentDensity(state: MultiphysicsState): number {
  return state.fields.electrochemistry.localCurrentDensity;
}

export function getCriticalCurrentDensity(state: MultiphysicsState): number {
  return state.fields.electrochemistry.criticalCurrentDensity;
}

export function getAluminaConcentration(state: MultiphysicsState): number {
  return state.fields.thermochemistry.aluminaConcentration;
}

export function getTemperature(state: MultiphysicsState): number {
  return state.fields.thermochemistry.temperature;
}

export function getAnodeGap(state: MultiphysicsState): number {
  return state.fields.material.anodeGap;
}

export function getCellVoltage(state: MultiphysicsState): number {
  return state.derived.cellVoltage;
}

export function isAnodeEffect(state: MultiphysicsState): boolean {
  return state.derived.isAnodeEffect;
}

export function getAnodeEffectDuration(state: MultiphysicsState): number {
  return state.derived.anodeEffectDuration;
}

export function getAnodeEffectCount(state: MultiphysicsState): number {
  return state.derived.anodeEffectCount;
}

export function getPowerDensity(state: MultiphysicsState): number {
  return state.derived.powerDensity;
}

export function getCurrentEfficiency(state: MultiphysicsState): number {
  return state.derived.currentEfficiency;
}

export function getElectrolyteConductivity(state: MultiphysicsState): number {
  return state.fields.thermochemistry.electrolyteConductivity;
}

export function getOverpotential(state: MultiphysicsState): number {
  return state.fields.electrochemistry.overpotential;
}
