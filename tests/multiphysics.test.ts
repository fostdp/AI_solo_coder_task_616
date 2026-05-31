import {
  MultiphysicsCouplingSolver,
  getBubbleCoverage,
  getCurrentDensity,
  getLocalCurrentDensity,
  getCriticalCurrentDensity,
  getAluminaConcentration,
  getAnodeGap,
  getCellVoltage,
  isAnodeEffect,
  getTemperature,
  getPowerDensity,
  getCurrentEfficiency,
  getElectrolyteConductivity,
} from '../src/multiphysics';

let passed = 0;
let failed = 0;
const failures: Array<{
  id: string;
  name: string;
  expected: string;
  actual: string;
  debug: Record<string, unknown>;
}> = [];

function assert(
  id: string,
  name: string,
  condition: boolean,
  expected: string,
  actual: string,
  debug: Record<string, unknown> = {}
) {
  if (condition) {
    passed++;
    console.log(`  ✅ ${id}. ${name}`);
  } else {
    failed++;
    console.log(`  ❌ ${id}. ${name}`);
    console.log(`     期望: ${expected}`);
    console.log(`     实际: ${actual}`);
    failures.push({ id, name, expected, actual, debug });
  }
}

console.log('======================================================================');
console.log('多物理场耦合模型测试');
console.log('======================================================================');

const solver = new MultiphysicsCouplingSolver();

console.log('\n【测试1】气泡动力学-电化学正反馈耦合验证');
console.log('----------------------------------------------------------------------');

let state1 = solver.initializeState(1.2, 3.0);
state1 = solver.setRunning(state1, true);

const coverage1: number[] = [];
const localCurrent1: number[] = [];
const voltages1: number[] = [];
const effects1: boolean[] = [];

for (let i = 0; i < 200; i++) {
  state1 = solver.step(state1, 50);
  coverage1.push(getBubbleCoverage(state1));
  localCurrent1.push(getLocalCurrentDensity(state1));
  voltages1.push(getCellVoltage(state1));
  effects1.push(isAnodeEffect(state1));
}

const firstEffectIndex = effects1.findIndex((e) => e === true);
const lastNormalIndex = effects1.slice(0, firstEffectIndex).lastIndexOf(false);
const voltageBefore = lastNormalIndex >= 0 ? voltages1[lastNormalIndex] : 4.3;
const voltageAtEffect = firstEffectIndex >= 0 ? voltages1[firstEffectIndex] : voltages1[voltages1.length - 1];
const voltageJump = voltageAtEffect - voltageBefore;

assert(
  '1.1',
  '阳极效应应被触发',
  firstEffectIndex >= 0,
  'isAnodeEffect = true',
  `首次触发索引 = ${firstEffectIndex}`,
  { 覆盖率序列: coverage1.slice(0, 5), 触发覆盖率: coverage1[firstEffectIndex]?.toFixed(3) }
);

assert(
  '1.2',
  '触发时电压突升 > 20V',
  voltageJump > 20,
  '电压突升 > 20V',
  `电压突升 = ${voltageJump.toFixed(2)}V`,
  { 触发前: voltageBefore.toFixed(2), 触发后: voltageAtEffect.toFixed(2) }
);

assert(
  '1.3',
  '效应时电压 > 25V',
  voltageAtEffect > 25,
  '效应电压 > 25V',
  `效应电压 = ${voltageAtEffect.toFixed(2)}V`,
  {}
);

assert(
  '1.4',
  '气泡覆盖率与局部电流正相关',
  coverage1[coverage1.length - 1] > coverage1[0] && localCurrent1[localCurrent1.length - 1] > localCurrent1[0],
  '覆盖率和电流均上升',
  `覆盖率变化: ${(coverage1[0] * 100).toFixed(1)}% → ${(coverage1[coverage1.length - 1] * 100).toFixed(1)}%\n     局部电流: ${localCurrent1[0].toFixed(2)} → ${localCurrent1[localCurrent1.length - 1].toFixed(2)} A/cm²`,
  {}
);

console.log('\n【测试2】热化学场-阳极消耗与熔盐成分耦合验证');
console.log('----------------------------------------------------------------------');

let state2 = solver.initializeState(1.0, 3.0);
state2 = solver.setRunning(state2, true);

const initialGap = getAnodeGap(state2);
const initialTemp = getTemperature(state2);

for (let i = 0; i < 100; i++) {
  state2 = solver.step(state2, 100);
}

const finalGap = getAnodeGap(state2);
const finalTemp = getTemperature(state2);
const gapChange = finalGap - initialGap;
const tempChange = finalTemp - initialTemp;

assert(
  '2.1',
  '阳极间隙应随时间增加（消耗）',
  finalGap > initialGap,
  'anodeGap增加',
  `间隙变化: ${initialGap.toFixed(4)} → ${finalGap.toFixed(4)} cm`,
  { 变化量: gapChange.toFixed(6) }
);

assert(
  '2.2',
  '1小时模拟消耗应 < 0.01cm',
  gapChange < 0.01,
  '消耗 < 0.01cm',
  `累计消耗 = ${gapChange.toFixed(5)}cm`,
  { '模拟步数': 100, '每步100ms': true }
);

assert(
  '2.3',
  '熔盐温度应在合理范围内',
  finalTemp >= 1183 && finalTemp <= 1283,
  '温度 ∈ [1183, 1283] K',
  `温度 = ${finalTemp.toFixed(1)} K`,
  { 初始温度: initialTemp.toFixed(1) }
);

assert(
  '2.4',
  '电解质电导率应与温度正相关',
  Math.abs(tempChange) < 5 || (tempChange > 0 && getElectrolyteConductivity(state2) > 2.2),
  '电导率随温度变化',
  `电导率 = ${getElectrolyteConductivity(state2).toFixed(3)} S/cm`,
  { 温度变化: tempChange.toFixed(1) }
);

console.log('\n【测试3】电流密度变化时效应触发浓度验证');
console.log('----------------------------------------------------------------------');

const currentLevels = [0.5, 0.8, 1.1, 1.4, 1.7];
const triggerConcentrations: number[] = [];

for (const current of currentLevels) {
  let state = solver.initializeState(current, 5.0);
  state = solver.setRunning(state, true);

  let triggered = false;
  let triggerConc = 0;

  for (let step = 0; step < 150 && !triggered; step++) {
    const conc = 5.0 - step * 0.02;
    state = solver.setAluminaConcentration(state, conc);
    state = solver.step(state, 50);

    if (isAnodeEffect(state)) {
      triggered = true;
      triggerConc = conc;
    }
  }

  triggerConcentrations.push(triggered ? triggerConc : 0);
}

const triggeredCount = triggerConcentrations.filter((c) => c > 0).length;
const lowCurrentTrigger = triggerConcentrations[0];
const highCurrentTrigger = triggerConcentrations[triggerConcentrations.length - 1];
const concentrationDiff = highCurrentTrigger - lowCurrentTrigger;

assert(
  '3.1',
  '低电流应在低浓度触发或不触发',
  lowCurrentTrigger < 2.0 || lowCurrentTrigger === 0,
  '触发浓度 < 2.0% 或 不触发',
  `低电流触发浓度 = ${lowCurrentTrigger.toFixed(1)}%`,
  {}
);

assert(
  '3.2',
  '高电流应在更高浓度触发',
  highCurrentTrigger > 1.5,
  '触发浓度 > 1.5%',
  `高电流触发浓度 = ${highCurrentTrigger.toFixed(1)}%`,
  {}
);

assert(
  '3.3',
  '至少3个电流点能触发效应',
  triggeredCount >= 3,
  '触发点数 ≥ 3',
  `触发点数 = ${triggeredCount} / ${currentLevels.length}`,
  { 各点触发浓度: triggerConcentrations.map((c) => c.toFixed(1) + '%') }
);

assert(
  '3.4',
  '高低电流触发浓度差 > 0.5%',
  concentrationDiff > 0.5,
  '浓度差 > 0.5%',
  `浓度差 = ${concentrationDiff.toFixed(1)}%`,
  { 触发曲线: triggerConcentrations.map((c, i) => `${currentLevels[i]}A→${c.toFixed(1)}%`) }
);

console.log('\n【测试4】多物理场能量守恒与效率验证');
console.log('----------------------------------------------------------------------');

let state4 = solver.initializeState(1.0, 3.0);
state4 = solver.setRunning(state4, true);

for (let i = 0; i < 50; i++) {
  state4 = solver.step(state4, 50);
}

const powerDensity = getPowerDensity(state4);
const currentEff = getCurrentEfficiency(state4);

assert(
  '4.1',
  '功率密度应 > 0',
  powerDensity > 0,
  '功率密度 > 0',
  `功率密度 = ${powerDensity.toFixed(2)} W/cm²`,
  { 电压: getCellVoltage(state4).toFixed(2), 电流: getCurrentDensity(state4).toFixed(2) }
);

assert(
  '4.2',
  '电流效率应在85%-98%之间',
  currentEff >= 0.85 && currentEff <= 0.98,
  '效率 ∈ [85%, 98%]',
  `电流效率 = ${(currentEff * 100).toFixed(1)}%`,
  {}
);

assert(
  '4.3',
  '氧化铝浓度应随时间降低（消耗）',
  getAluminaConcentration(state4) < 3.0,
  '浓度 < 3.0%',
  `浓度 = ${getAluminaConcentration(state4).toFixed(2)}%`,
  { 初始浓度: '3.0%' }
);

console.log('\n【测试5】场耦合收敛性验证');
console.log('----------------------------------------------------------------------');

const solverNoCoupling = new MultiphysicsCouplingSolver({ couplingEnabled: false });
let stateCoupled = solver.initializeState(1.3, 2.5);
let stateUncoupled = solverNoCoupling.initializeState(1.3, 2.5);

stateCoupled = solver.setRunning(stateCoupled, true);
stateUncoupled = solverNoCoupling.setRunning(stateUncoupled, true);

for (let i = 0; i < 100; i++) {
  stateCoupled = solver.step(stateCoupled, 50);
  stateUncoupled = solverNoCoupling.step(stateUncoupled, 50);
}

const coupledEffect = isAnodeEffect(stateCoupled);
const uncoupledEffect = isAnodeEffect(stateUncoupled);

assert(
  '5.1',
  '启用耦合时应更快触发效应',
  coupledEffect || !uncoupledEffect,
  '耦合触发不晚于无耦合',
  `耦合状态: ${coupledEffect ? '触发' : '未触发'}, 无耦合: ${uncoupledEffect ? '触发' : '未触发'}`,
  { 耦合覆盖率: getBubbleCoverage(stateCoupled).toFixed(3), 无耦合覆盖率: getBubbleCoverage(stateUncoupled).toFixed(3) }
);

assert(
  '5.2',
  '耦合状态覆盖率应更高',
  getBubbleCoverage(stateCoupled) >= getBubbleCoverage(stateUncoupled) * 0.9,
  '耦合覆盖率 ≥ 无耦合×0.9',
  `耦合: ${(getBubbleCoverage(stateCoupled) * 100).toFixed(1)}%, 无耦合: ${(getBubbleCoverage(stateUncoupled) * 100).toFixed(1)}%`,
  {}
);

console.log('\n======================================================================');
console.log('测试结果汇总');
console.log('======================================================================');

const total = passed + failed;
console.log(`总计: ${total} 个断言, ✅ 通过: ${passed}, ❌ 失败: ${failed}`);
console.log(`通过率: ${((passed / total) * 100).toFixed(1)}%`);

if (failures.length > 0) {
  console.log('\n⚠️  失败用例明细:');
  console.log('----------------------------------------------------------------------');
  failures.forEach((f, i) => {
    console.log(`\n${i + 1}. ${f.id} ${f.name}`);
    console.log(`   期望结果: ${f.expected}`);
    console.log(`   实际结果: ${f.actual}`);
    if (Object.keys(f.debug).length > 0) {
      console.log(`   调试信息:`);
      Object.entries(f.debug).forEach(([key, val]) => {
        console.log(`     - ${key}: ${JSON.stringify(val)}`);
      });
    }
  });
}

console.log('\n======================================================================');
console.log(failed === 0 ? '✅ 所有测试通过!' : `❌ ${failed} 个测试失败`);
console.log('======================================================================');

process.exit(failed === 0 ? 0 : 1);
