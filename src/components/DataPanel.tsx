import { useEffect, useRef, useState } from 'react';
import { useSimulationStore } from '../store/useSimulationStore';
import { AlertTriangle, CheckCircle, Zap, Activity, BarChart3, Thermometer, Gauge, Flame } from 'lucide-react';
import { fetchEffectStatistics, EffectStatistics } from '../utils/api';

export default function DataPanel() {
  const {
    cellVoltage,
    bubbleCoverage,
    isAnodeEffect,
    currentDensity,
    criticalCurrentDensity,
    localCurrentDensity,
    anodeEffectDuration,
    anodeEffectCount,
    temperature,
    powerDensity,
    currentEfficiency,
    overpotential,
    electrolyteConductivity,
    voltageHistory,
  } = useSimulationStore();

  const [statistics, setStatistics] = useState<EffectStatistics | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchEffectStatistics().then(setStatistics).catch(console.error);
    }, 5000);
    fetchEffectStatistics().then(setStatistics).catch(console.error);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || voltageHistory.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    const width = rect.width;
    const height = rect.height;

    ctx.clearRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = (height / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const maxVoltage = isAnodeEffect ? 50 : 6;
    const minVoltage = isAnodeEffect ? 20 : 4;
    const range = maxVoltage - minVoltage;

    ctx.beginPath();
    ctx.strokeStyle = isAnodeEffect ? '#ef4444' : '#3b82f6';
    ctx.lineWidth = 2;

    voltageHistory.forEach((voltage, index) => {
      const x = (index / (voltageHistory.length - 1 || 1)) * width;
      const y = height - ((voltage - minVoltage) / range) * height;
      if (index === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
  }, [voltageHistory, isAnodeEffect]);

  const formatDuration = (ms: number) => {
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${seconds % 60}s`;
  };

  return (
    <div className="bg-slate-800/90 backdrop-blur-sm rounded-xl p-5 shadow-xl border border-slate-700">
      <h2 className="text-xl font-bold text-white mb-5 flex items-center gap-2">
        <Activity size={22} />
        实时数据
      </h2>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
          <div className="flex items-center gap-2">
            <Zap size={20} className={isAnodeEffect ? 'text-red-500 animate-pulse' : 'text-yellow-500'} />
            <span className="text-slate-300">槽电压</span>
          </div>
          <span
            className={`font-mono text-xl font-bold ${
              isAnodeEffect ? 'text-red-500' : 'text-yellow-500'
            }`}
          >
            {cellVoltage.toFixed(2)} V
          </span>
        </div>

        <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full bg-blue-400/30 flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-blue-400"></div>
            </div>
            <span className="text-slate-300">气泡覆盖率</span>
          </div>
          <span className="font-mono text-xl font-bold text-blue-400">
            {(bubbleCoverage * 100).toFixed(1)}%
          </span>
        </div>

        <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
          <span className="text-slate-300">电流密度比</span>
          <div className="flex items-center gap-2">
            <div className="w-24 h-2 bg-slate-700 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  currentDensity > criticalCurrentDensity
                    ? 'bg-red-500'
                    : 'bg-green-500'
                }`}
                style={{
                  width: `${Math.min(
                    (currentDensity / criticalCurrentDensity) * 100,
                    150
                  )}%`,
                }}
              ></div>
            </div>
            <span
              className={`font-mono text-sm ${
                currentDensity > criticalCurrentDensity
                  ? 'text-red-500'
                  : 'text-green-500'
              }`}
            >
              {((currentDensity / criticalCurrentDensity) * 100).toFixed(0)}%
            </span>
          </div>
        </div>

        <div
          className={`flex items-center justify-between p-3 rounded-lg border ${
            isAnodeEffect
              ? 'bg-red-900/30 border-red-500/50'
              : 'bg-green-900/30 border-green-500/50'
          }`}
        >
          <div className="flex items-center gap-2">
            {isAnodeEffect ? (
              <AlertTriangle size={20} className="text-red-500 animate-pulse" />
            ) : (
              <CheckCircle size={20} className="text-green-500" />
            )}
            <span className={isAnodeEffect ? 'text-red-300' : 'text-green-300'}>
              阳极效应状态
            </span>
          </div>
          <div className="text-right">
            <span
              className={`font-bold ${
                isAnodeEffect ? 'text-red-500' : 'text-green-500'
              }`}
            >
              {isAnodeEffect ? '触发中 ⚡' : '正常 ✓'}
            </span>
            {isAnodeEffect && (
              <div className="text-xs text-red-400 font-mono">
                持续: {formatDuration(anodeEffectDuration)}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-slate-900/50 rounded-lg p-2.5">
            <div className="flex items-center gap-1.5 mb-1">
              <Thermometer size={14} className="text-orange-400" />
              <span className="text-xs text-slate-400">熔盐温度</span>
            </div>
            <span className="font-mono text-sm text-orange-300">
              {(temperature - 273.15).toFixed(1)}°C
            </span>
          </div>

          <div className="bg-slate-900/50 rounded-lg p-2.5">
            <div className="flex items-center gap-1.5 mb-1">
              <Flame size={14} className="text-red-400" />
              <span className="text-xs text-slate-400">功率密度</span>
            </div>
            <span className="font-mono text-sm text-red-300">
              {powerDensity.toFixed(2)} W/cm²
            </span>
          </div>

          <div className="bg-slate-900/50 rounded-lg p-2.5">
            <div className="flex items-center gap-1.5 mb-1">
              <Gauge size={14} className="text-green-400" />
              <span className="text-xs text-slate-400">电流效率</span>
            </div>
            <span className="font-mono text-sm text-green-300">
              {(currentEfficiency * 100).toFixed(1)}%
            </span>
          </div>

          <div className="bg-slate-900/50 rounded-lg p-2.5">
            <div className="flex items-center gap-1.5 mb-1">
              <Zap size={14} className="text-purple-400" />
              <span className="text-xs text-slate-400">过电位</span>
            </div>
            <span className="font-mono text-sm text-purple-300">
              {(overpotential * 1000).toFixed(0)} mV
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between p-2.5 bg-slate-900/50 rounded-lg">
          <span className="text-xs text-slate-400">电解质电导率</span>
          <span className="font-mono text-sm text-cyan-300">
            {electrolyteConductivity.toFixed(2)} S/cm
          </span>
        </div>

        <div className="flex items-center justify-between p-2.5 bg-slate-900/50 rounded-lg">
          <span className="text-xs text-slate-400">局部电流密度</span>
          <span className="font-mono text-sm text-amber-300">
            {localCurrentDensity.toFixed(2)} A/cm²
          </span>
        </div>

        {statistics && (
          <div className="bg-slate-900/50 rounded-lg p-3">
            <div className="flex items-center gap-2 mb-2">
              <BarChart3 size={16} className="text-cyan-400" />
              <span className="text-sm font-semibold text-slate-300">效应统计</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="text-slate-400">
                本次触发: <span className="text-white font-mono">{anodeEffectCount}次</span>
              </div>
              <div className="text-slate-400">
                历史效应率: <span className="text-cyan-400 font-mono">
                  {(statistics.effectFrequency * 100).toFixed(1)}%
                </span>
              </div>
              <div className="text-slate-400">
                总快照: <span className="text-white font-mono">{statistics.totalSnapshots}</span>
              </div>
              <div className="text-slate-400">
                效应快照: <span className="text-red-400 font-mono">{statistics.effectSnapshots}</span>
              </div>
            </div>
          </div>
        )}

        <div className="pt-2">
          <div className="flex justify-between text-sm text-slate-400 mb-2">
            <span>电压趋势</span>
            <span className="text-xs">
              {isAnodeEffect ? '范围: 20-50V' : '范围: 4-6V'}
            </span>
          </div>
          <div className="h-24 bg-slate-900/50 rounded-lg overflow-hidden">
            <canvas ref={canvasRef} className="w-full h-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
