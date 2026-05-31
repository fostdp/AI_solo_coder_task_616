import CellCanvas from '../components/CellCanvas';
import ControlPanel from '../components/ControlPanel';
import DataPanel from '../components/DataPanel';
import SnapshotList from '../components/SnapshotList';

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <header className="bg-slate-900/80 backdrop-blur-sm border-b border-slate-700 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="text-3xl">⚡</div>
              <div>
                <h1 className="text-xl font-bold text-white">
                  电解铝阳极效应模拟
                </h1>
                <p className="text-xs text-slate-400">
                  Aluminum Reduction Cell Anode Effect Simulator
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-sm text-slate-400">
              <div className="hidden md:flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                <span>实时模拟中</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-3 space-y-6">
            <ControlPanel />
          </div>

          <div className="lg:col-span-6">
            <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl overflow-hidden shadow-xl border border-slate-700">
              <div className="aspect-[4/3] w-full">
                <CellCanvas />
              </div>
            </div>
            <div className="mt-4 bg-slate-800/50 backdrop-blur-sm rounded-xl p-4 border border-slate-700">
              <h3 className="text-sm font-semibold text-slate-300 mb-2">
                📚 阳极效应原理
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                当电解槽中的氧化铝浓度降低时，临界电流密度随之下降。当工作电流密度超过临界值，
                且阳极表面气泡覆盖率超过85%时，会触发阳极效应。此时槽电压会从正常的4-6V
                突然升高到20-50V，并伴随强烈的弧光放电现象。
              </p>
            </div>
          </div>

          <div className="lg:col-span-3 space-y-6">
            <DataPanel />
            <SnapshotList />
          </div>
        </div>
      </main>

      <footer className="mt-12 py-6 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs text-slate-500">
          <p>电解铝阳极效应模拟器 · 用于教学演示和科研辅助</p>
          <p className="mt-1">基于简化的气泡成核和阳极效应物理模型</p>
        </div>
      </footer>
    </div>
  );
}
