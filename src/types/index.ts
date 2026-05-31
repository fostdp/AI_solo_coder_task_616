export interface ParameterSnapshot {
  id: number;
  currentDensity: number;
  aluminaConcentration: number;
  criticalCurrentDensity: number;
  cellVoltage: number;
  bubbleCoverage: number;
  isAnodeEffect: boolean;
  timestamp: string;
  anodeGap: number;
  anodeEffectDuration: number;
  anodeEffectCount: number;
}

export interface SimulationState {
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
}

export interface Bubble {
  id: number;
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface Arc {
  id: number;
  x: number;
  y: number;
  intensity: number;
  life: number;
}
