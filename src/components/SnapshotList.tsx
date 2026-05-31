import { useEffect } from 'react';
import { Trash2, Clock, Zap, Activity, Gauge, Repeat } from 'lucide-react';
import { useSimulationStore } from '../store/useSimulationStore';

export default function SnapshotList() {
  const { snapshots, loadSnapshots, removeSnapshot } = useSimulationStore();

  useEffect(() => {
    loadSnapshots();
  }, [loadSnapshots]);

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const formatDuration = (ms: number) => {
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m${seconds % 60}s`;
  };

  return (
    <div className="bg-slate-800/90 backdrop-blur-sm rounded-xl p-5 shadow-xl border border-slate-700">
      <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
        <Clock size={22} />
        历史快照
        <span className="text-sm font-normal text-slate-400 ml-auto">
          共 {snapshots.length} 条
        </span>
      </h2>

      <div className="space-y-3 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
        {snapshots.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <div className="text-4xl mb-2">📋</div>
            <p>暂无快照记录</p>
            <p className="text-xs mt-1">点击"保存快照"记录当前参数</p>
          </div>
        ) : (
          snapshots.map((snapshot) => (
            <div
              key={snapshot.id}
              className={`p-3 rounded-lg border transition-all ${
                snapshot.isAnodeEffect
                  ? 'bg-red-900/20 border-red-500/30'
                  : 'bg-slate-900/50 border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">
                    #{snapshot.id}
                  </span>
                  <span className="text-xs text-slate-400">
                    {formatTime(snapshot.timestamp)}
                  </span>
                </div>
                <button
                  onClick={() => removeSnapshot(snapshot.id)}
                  className="text-slate-500 hover:text-red-400 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-1">
                  <Activity size={12} className="text-blue-400" />
                  <span className="text-slate-400">电流:</span>
                  <span className="text-white font-mono">
                    {snapshot.currentDensity.toFixed(2)} A/cm²
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-slate-400">氧化铝:</span>
                  <span className="text-white font-mono">
                    {snapshot.aluminaConcentration.toFixed(1)}%
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Zap size={12} className={snapshot.isAnodeEffect ? 'text-red-400' : 'text-yellow-400'} />
                  <span className="text-slate-400">电压:</span>
                  <span
                    className={`font-mono ${
                      snapshot.isAnodeEffect ? 'text-red-400' : 'text-yellow-400'
                    }`}
                  >
                    {snapshot.cellVoltage.toFixed(2)} V
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-2 h-2 rounded-full bg-blue-400"></div>
                  <span className="text-slate-400">气泡:</span>
                  <span className="text-white font-mono">
                    {(snapshot.bubbleCoverage * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Gauge size={12} className="text-purple-400" />
                  <span className="text-slate-400">极距:</span>
                  <span className="text-white font-mono">
                    {(snapshot.anodeGap || 0.15).toFixed(3)}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Repeat size={12} className="text-orange-400" />
                  <span className="text-slate-400">累计:</span>
                  <span className="text-white font-mono">
                    {snapshot.anodeEffectCount || 0}次
                  </span>
                </div>
              </div>

              {snapshot.isAnodeEffect && (
                <div className="mt-2 flex items-center justify-between">
                  <div className="text-xs text-red-400 flex items-center gap-1">
                    <span>⚡</span> 阳极效应触发
                  </div>
                  {(snapshot.anodeEffectDuration || 0) > 0 && (
                    <div className="text-xs text-red-400 font-mono">
                      持续 {formatDuration(snapshot.anodeEffectDuration || 0)}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
