import { create } from 'zustand';
import { ParameterSnapshot } from '../types';
import {
  MultiphysicsState,
  MultiphysicsCouplingSolver,
  getBubbleCoverage,
  getCurrentDensity,
  getCriticalCurrentDensity,
  getAluminaConcentration,
  getAnodeGap,
  getCellVoltage,
  isAnodeEffect,
  getAnodeEffectDuration,
  getAnodeEffectCount,
  getLocalCurrentDensity,
  getTemperature,
  getPowerDensity,
  getCurrentEfficiency,
  getOverpotential,
  getElectrolyteConductivity,
} from '../multiphysics';
import {
  fetchSnapshots,
  createSnapshot as apiCreateSnapshot,
  deleteSnapshot as apiDeleteSnapshot,
} from '../utils/api';

interface SimulationStore {
  multiphysicsState: MultiphysicsState;
  solver: MultiphysicsCouplingSolver;
  snapshots: ParameterSnapshot[];
  voltageHistory: number[];
  currentDensity: number;
  aluminaConcentration: number;
  criticalCurrentDensity: number;
  cellVoltage: number;
  bubbleCoverage: number;
  isAnodeEffect: boolean;
  time: number;
  isRunning: boolean;
  anodeGap: number;
  anodeEffectDuration: number;
  anodeEffectCount: number;
  localCurrentDensity: number;
  temperature: number;
  powerDensity: number;
  currentEfficiency: number;
  overpotential: number;
  electrolyteConductivity: number;
  setCurrentDensity: (value: number) => void;
  setAluminaConcentration: (value: number) => void;
  setIsRunning: (value: boolean) => void;
  update: (deltaTime: number) => void;
  loadSnapshots: () => Promise<void>;
  saveSnapshot: () => Promise<void>;
  removeSnapshot: (id: number) => Promise<void>;
  addVoltagePoint: (voltage: number) => void;
  resetAnodeGap: () => void;
  resetSimulation: () => void;
}

const solver = new MultiphysicsCouplingSolver();
const initialState = solver.initializeState(0.8, 3.0);

function extractFlatState(state: MultiphysicsState) {
  return {
    currentDensity: getCurrentDensity(state),
    aluminaConcentration: getAluminaConcentration(state),
    criticalCurrentDensity: getCriticalCurrentDensity(state),
    cellVoltage: getCellVoltage(state),
    bubbleCoverage: getBubbleCoverage(state),
    isAnodeEffect: isAnodeEffect(state),
    time: state.time,
    isRunning: state.isRunning,
    anodeGap: getAnodeGap(state),
    anodeEffectDuration: getAnodeEffectDuration(state),
    anodeEffectCount: getAnodeEffectCount(state),
    localCurrentDensity: getLocalCurrentDensity(state),
    temperature: getTemperature(state),
    powerDensity: getPowerDensity(state),
    currentEfficiency: getCurrentEfficiency(state),
    overpotential: getOverpotential(state),
    electrolyteConductivity: getElectrolyteConductivity(state),
  };
}

export const useSimulationStore = create<SimulationStore>((set, get) => ({
  multiphysicsState: initialState,
  solver,
  snapshots: [],
  voltageHistory: [],
  ...extractFlatState(initialState),

  setCurrentDensity: (value) =>
    set((state) => {
      const newMpState = state.solver.setCurrentDensity(state.multiphysicsState, value);
      return {
        multiphysicsState: newMpState,
        ...extractFlatState(newMpState),
      };
    }),

  setAluminaConcentration: (value) =>
    set((state) => {
      const newMpState = state.solver.setAluminaConcentration(state.multiphysicsState, value);
      return {
        multiphysicsState: newMpState,
        ...extractFlatState(newMpState),
      };
    }),

  setIsRunning: (value) =>
    set((state) => {
      const newMpState = state.solver.setRunning(state.multiphysicsState, value);
      return {
        multiphysicsState: newMpState,
        isRunning: value,
      };
    }),

  resetAnodeGap: () =>
    set((state) => {
      const newMpState = state.solver.resetAnodeGap(state.multiphysicsState);
      return {
        multiphysicsState: newMpState,
        anodeGap: getAnodeGap(newMpState),
      };
    }),

  resetSimulation: () =>
    set(() => {
      const newState = solver.initializeState(0.8, 3.0);
      return {
        multiphysicsState: newState,
        voltageHistory: [],
        ...extractFlatState(newState),
      };
    }),

  update: (deltaTime) =>
    set((state) => {
      if (!state.isRunning) return state;

      const newMpState = state.solver.step(state.multiphysicsState, deltaTime);
      return {
        multiphysicsState: newMpState,
        ...extractFlatState(newMpState),
      };
    }),

  loadSnapshots: async () => {
    try {
      const snapshots = await fetchSnapshots();
      set({ snapshots });
    } catch (error) {
      console.error('Failed to load snapshots:', error);
    }
  },

  saveSnapshot: async () => {
    const state = get();
    try {
      const snapshot = await apiCreateSnapshot({
        currentDensity: state.currentDensity,
        aluminaConcentration: state.aluminaConcentration,
        criticalCurrentDensity: state.criticalCurrentDensity,
        cellVoltage: state.cellVoltage,
        bubbleCoverage: state.bubbleCoverage,
        isAnodeEffect: state.isAnodeEffect,
        anodeGap: state.anodeGap,
        anodeEffectDuration: state.anodeEffectDuration,
        anodeEffectCount: state.anodeEffectCount,
      });
      set((prev) => ({
        snapshots: [snapshot, ...prev.snapshots],
      }));
    } catch (error) {
      console.error('Failed to save snapshot:', error);
    }
  },

  removeSnapshot: async (id: number) => {
    try {
      await apiDeleteSnapshot(id);
      set((prev) => ({
        snapshots: prev.snapshots.filter((s) => s.id !== id),
      }));
    } catch (error) {
      console.error('Failed to delete snapshot:', error);
    }
  },

  addVoltagePoint: (voltage: number) =>
    set((state) => {
      const history = [...state.voltageHistory, voltage];
      if (history.length > 100) {
        history.shift();
      }
      return { voltageHistory: history };
    }),
}));
