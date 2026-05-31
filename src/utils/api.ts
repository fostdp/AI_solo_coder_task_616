import { ParameterSnapshot } from '../types';

const API_BASE = '/api';

export interface EffectStatistics {
  totalSnapshots: number;
  effectSnapshots: number;
  totalEffectDuration: number;
  averageEffectDuration: number;
  effectFrequency: number;
}

export async function fetchSnapshots(): Promise<ParameterSnapshot[]> {
  const response = await fetch(`${API_BASE}/snapshots`);
  if (!response.ok) {
    throw new Error('Failed to fetch snapshots');
  }
  return response.json();
}

export async function fetchEffectStatistics(): Promise<EffectStatistics> {
  const response = await fetch(`${API_BASE}/snapshots/statistics`);
  if (!response.ok) {
    throw new Error('Failed to fetch statistics');
  }
  return response.json();
}

export async function createSnapshot(
  data: Omit<ParameterSnapshot, 'id' | 'timestamp'>
): Promise<ParameterSnapshot> {
  const response = await fetch(`${API_BASE}/snapshots`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    throw new Error('Failed to create snapshot');
  }
  return response.json();
}

export async function deleteSnapshot(id: number): Promise<void> {
  const response = await fetch(`${API_BASE}/snapshots/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error('Failed to delete snapshot');
  }
}
