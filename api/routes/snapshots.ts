import { Router } from 'express';
import {
  getAllSnapshots,
  createSnapshot,
  deleteSnapshot,
  getEffectStatistics,
  getEffectSnapshots,
  getEffectEvents,
  getTimeSeriesData,
  cleanupOldSnapshots,
} from '../db.js';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 100, 500);
    const offset = parseInt(req.query.offset as string) || 0;
    const snapshots = await getAllSnapshots(limit, offset);
    res.json(snapshots);
  } catch (error) {
    console.error('Error fetching snapshots:', error);
    res.status(500).json({ error: 'Failed to fetch snapshots' });
  }
});

router.get('/statistics', async (_req, res) => {
  try {
    const stats = await getEffectStatistics();
    res.json(stats);
  } catch (error) {
    console.error('Error fetching statistics:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

router.get('/effects', async (_req, res) => {
  try {
    const snapshots = await getEffectSnapshots();
    res.json(snapshots);
  } catch (error) {
    console.error('Error fetching effect snapshots:', error);
    res.status(500).json({ error: 'Failed to fetch effect snapshots' });
  }
});

router.get('/events', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const events = await getEffectEvents(limit);
    res.json(events);
  } catch (error) {
    console.error('Error fetching effect events:', error);
    res.status(500).json({ error: 'Failed to fetch effect events' });
  }
});

router.get('/timeseries', async (req, res) => {
  try {
    const hours = Math.min(parseInt(req.query.hours as string) || 24, 168);
    const data = await getTimeSeriesData(hours);
    res.json(data);
  } catch (error) {
    console.error('Error fetching time series data:', error);
    res.status(500).json({ error: 'Failed to fetch time series data' });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      currentDensity,
      aluminaConcentration,
      criticalCurrentDensity,
      cellVoltage,
      bubbleCoverage,
      isAnodeEffect,
      anodeGap,
      anodeEffectDuration,
      anodeEffectCount,
    } = req.body;

    if (
      typeof currentDensity !== 'number' ||
      typeof aluminaConcentration !== 'number' ||
      typeof criticalCurrentDensity !== 'number' ||
      typeof cellVoltage !== 'number' ||
      typeof bubbleCoverage !== 'number' ||
      typeof isAnodeEffect !== 'boolean'
    ) {
      return res.status(400).json({ error: 'Invalid parameter types' });
    }

    const snapshot = await createSnapshot(
      currentDensity,
      aluminaConcentration,
      criticalCurrentDensity,
      cellVoltage,
      bubbleCoverage,
      isAnodeEffect,
      anodeGap || 0.15,
      anodeEffectDuration || 0,
      anodeEffectCount || 0
    );
    res.status(201).json(snapshot);
  } catch (error) {
    console.error('Error creating snapshot:', error);
    res.status(500).json({ error: 'Failed to create snapshot' });
  }
});

router.delete('/cleanup', async (req, res) => {
  try {
    const days = Math.max(parseInt(req.query.days as string) || 30, 7);
    const deletedCount = await cleanupOldSnapshots(days);
    res.json({ 
      success: true, 
      message: `Cleaned up ${deletedCount} snapshots older than ${days} days` 
    });
  } catch (error) {
    console.error('Error cleaning up snapshots:', error);
    res.status(500).json({ error: 'Failed to cleanup snapshots' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid snapshot ID' });
    }

    const deleted = await deleteSnapshot(id);
    if (deleted) {
      res.status(204).send();
    } else {
      res.status(404).json({ error: 'Snapshot not found' });
    }
  } catch (error) {
    console.error('Error deleting snapshot:', error);
    res.status(500).json({ error: 'Failed to delete snapshot' });
  }
});

export default router;
