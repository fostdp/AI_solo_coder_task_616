import { Play, Pause, Save, RefreshCw } from 'lucide-react';
import { useSimulationStore } from '../store/useSimulationStore';

export default function ControlPanel() {
  const {
    currentDensity,
    aluminaConcentration,
    criticalCurrentDensity,
    anodeGap,
    anodeEffectCount,
    isRunning,
    setCurrentDensity,
    setAluminaConcentration,
    setIsRunning,
    saveSnapshot,
    resetAnodeGap,
  } = useSimulationStore();

  const INITIAL_ANODE_GAP = 0.15;
  const consumptionPercent = ((anodeGap - INITIAL_ANODE_GAP) / INITIAL_ANODE_GAP) * 100;

  return (
    <div className="bg-slate-800/90 backdrop-blur-sm rounded-xl p-5 shadow-xl border border-slate-700">
      <h2 className="text-xl font-bold text-white mb-5 flex items-center gap-2">
        <span className="text-2xl">⚙️</span>
        参数控制
      </h2>

      <div className="space-y-6">
        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-slate-300">
              电流密度
            </label>
            <span className="text-sm font-mono text-blue-400 bg-slate-700/50 px-2 py-1 rounded">
              {currentDensity.toFixed(2)} A/cm²
            </span>
          </div>
          <input
            type="range"
            min="0.5"
            max="1.5"
            step="0.01"
            value={currentDensity}
            onChange={(e) => setCurrentDensity(parseFloat(e.target.value))}
            className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer slider"
          />
          <div className="flex justify-between text-xs text-slate-500 mt-1">
            <span>0.5</span>
            <span className="text-orange-400">
              临界: {criticalCurrentDensity.toFixed(2)}
            </span>
            <span>1.5</span>
          </div>
        </div>

        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-slate-300">
              氧化铝浓度
            </label>
            <span className="text-sm font-mono text-green-400 bg-slate-700/50 px-2 py-1 rounded">
              {aluminaConcentration.toFixed(1)} wt%
            </span>
          </div>
          <input
            type="range"
            min="1"
            max="5"
            step="0.1"
            value={aluminaConcentration}
            onChange={(e) => setAluminaConcentration(parseFloat(e.target.value))}
            className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer slider"
          />
          <div className="flex justify-between text-xs text-slate-500 mt-1">
            <span>1.0</span>
            <span>低浓度 → 高浓度</span>
            <span>5.0</span>
          </div>
        </div>

        <div className="bg-slate-900/50 rounded-lg p-3">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-slate-300 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-400"></span>
              阳极极距
            </span>
            <button
              onClick={resetAnodeGap}
              className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1"
              title="重置阳极位置"
            >
              <RefreshCw size={12} />
              重置
            </button>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all"
                  style={{ width: `${Math.min(consumptionPercent * 2, 100)}%` }}
                ></div>
              </div>
              <div className="flex justify-between text-xs text-slate-500 mt-1">
                <span>初始</span>
                <span className="text-purple-400 font-mono">
                  {anodeGap.toFixed(4)} cm
                </span>
                <span>消耗</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-700">
          <div className="flex gap-3">
            <button
              onClick={() => setIsRunning(!isRunning)}
              className={`flex-1 py-3 px-4 rounded-lg font-medium flex items-center justify-center gap-2 transition-all ${
                isRunning
                  ? 'bg-orange-600 hover:bg-orange-700 text-white'
                  : 'bg-green-600 hover:bg-green-700 text-white'
              }`}
            >
              {isRunning ? <Pause size={18} /> : <Play size={18} />}
              {isRunning ? '暂停' : '开始'}
            </button>
            <button
              onClick={saveSnapshot}
              className="flex-1 py-3 px-4 rounded-lg font-medium flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white transition-all"
            >
              <Save size={18} />
              保存快照
            </button>
          </div>
        </div>

        <div className="bg-slate-900/50 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-slate-300 mb-2">💡 操作提示</h3>
          <ul className="text-xs text-slate-400 space-y-1">
            <li>• 提高电流密度会增加气泡产生</li>
            <li>• 降低氧化铝浓度会降低临界电流密度</li>
            <li>• 气泡覆盖率与电流密度形成正反馈</li>
            <li>• 高电流下阳极消耗加快，极距增大</li>
            <li>• 本次运行已触发 {anodeEffectCount} 次阳极效应</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
