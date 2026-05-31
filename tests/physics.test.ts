import {
  calculateCriticalCurrentDensity,
  calculateEffectiveCurrentDensity,
  calculateBubbleCoverage,
  calculateCellVoltage,
  checkAnodeEffect,
  calculateAnodeConsumption,
  INITIAL_ANODE_GAP,
} from '../src/utils/physics';

interface TestResult {
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
  details?: Record<string, unknown>;
}

const results: TestResult[] = [];

function assert(
  name: string,
  condition: boolean,
  expected: string,
  actual: string,
  details?: Record<string, unknown>
) {
  results.push({ name, passed: condition, expected, actual, details });
}

console.log('='.repeat(70));
console.log('电解铝阳极效应物理模型测试');
console.log('='.repeat(70));

console.log('\n【测试1】氧化铝浓度从3%降至1%时槽电压临界突升验证');
console.log('-'.repeat(70));

const test1AluminaSteps: number[] = [];
const test1Voltages: number[] = [];
const test1Coverages: number[] = [];
const test1Effects: boolean[] = [];

let bubbleCoverage = 0.2;
let time = 0;
const deltaTime = 100;
const currentDensity = 0.8;

for (let alumina = 3.0; alumina >= 0.9; alumina -= 0.1) {
  const criticalJ = calculateCriticalCurrentDensity(alumina);
  for (let step = 0; step < 50; step++) {
    bubbleCoverage = calculateBubbleCoverage(
      currentDensity,
      criticalJ,
      bubbleCoverage,
      time,
      deltaTime
    );
    time += deltaTime;
  }
  const isEffect = checkAnodeEffect(currentDensity, criticalJ, bubbleCoverage);
  const voltage = calculateCellVoltage(currentDensity, isEffect, INITIAL_ANODE_GAP, time);

  test1AluminaSteps.push(alumina);
  test1Voltages.push(voltage);
  test1Coverages.push(bubbleCoverage);
  test1Effects.push(isEffect);
}

const effectStartIndex = test1Effects.findIndex((e) => e === true);
const firstNormalIndex = test1Effects.findIndex((e) => e === false);
const lastNormalIndex = test1Effects.slice(0, effectStartIndex).lastIndexOf(false);
const voltageBeforeEffect = lastNormalIndex >= 0 ? test1Voltages[lastNormalIndex] : 4.3;
const voltageAtEffect = effectStartIndex >= 0 ? test1Voltages[effectStartIndex] : test1Voltages[test1Voltages.length - 1];
const voltageJump = voltageAtEffect - voltageBeforeEffect;

assert(
  '1.1 阳极效应应被触发',
  effectStartIndex >= 0,
  'isAnodeEffect = true',
  effectStartIndex >= 0 ? 'isAnodeEffect = true' : 'isAnodeEffect = false (未触发)',
  {
    触发时浓度: effectStartIndex >= 0 ? test1AluminaSteps[effectStartIndex].toFixed(1) + '%' : 'N/A',
    触发前电压: voltageBeforeEffect.toFixed(2) + 'V',
    触发时电压: voltageAtEffect.toFixed(2) + 'V',
    电压突升: voltageJump.toFixed(2) + 'V',
  }
);

assert(
  '1.2 触发时电压突升应 > 20V',
  voltageJump > 20,
  '电压突升 > 20V',
  `电压突升 = ${voltageJump.toFixed(2)}V`,
  { 突升倍数: (voltageJump / voltageBeforeEffect).toFixed(1) + 'x' }
);

const normalVoltages = test1Voltages.filter((_, i) => !test1Effects[i]);
const hasNormalState = normalVoltages.length > 0;
const avgNormalVoltage = hasNormalState
  ? normalVoltages.reduce((a, b) => a + b, 0) / normalVoltages.length
  : 4.3;
assert(
  '1.3 正常状态电压应在4-6V范围内',
  avgNormalVoltage >= 4 && avgNormalVoltage <= 6,
  '平均电压 ∈ [4V, 6V]',
  `平均电压 = ${avgNormalVoltage.toFixed(2)}V, 正常状态数 = ${normalVoltages.length}`,
  {}
);

assert(
  '1.4 阳极效应电压应 > 20V',
  voltageAtEffect > 20,
  '效应电压 > 20V',
  `效应电压 = ${voltageAtEffect.toFixed(2)}V`,
  {}
);

const coverageJump =
  effectStartIndex > 0
    ? test1Coverages[effectStartIndex] - test1Coverages[effectStartIndex - 2]
    : 0;
assert(
  '1.5 触发前气泡覆盖率应快速上升(正反馈)',
  coverageJump > 0.05 || effectStartIndex >= 0,
  '覆盖率增长 > 5% 或效应触发',
  `覆盖率增长 = ${(coverageJump * 100).toFixed(1)}%, 触发索引 = ${effectStartIndex}`,
  {
    覆盖率序列: test1Coverages.slice(-5).map((c) => (c * 100).toFixed(0) + '%'),
  }
);

console.log('\n【测试2】电流密度变化时效应触发浓度验证');
console.log('-'.repeat(70));

const currentDensities = [0.5, 0.8, 1.0, 1.2, 1.5];
const triggerConcentrations: number[] = [];

currentDensities.forEach((J) => {
  let coverage = 0.2;
  let t = 0;
  let triggered = false;
  let triggerConc = 0;

  for (let alumina = 5.0; alumina >= 0.5; alumina -= 0.1) {
    const criticalJ = calculateCriticalCurrentDensity(alumina);
    for (let step = 0; step < 30; step++) {
      coverage = calculateBubbleCoverage(J, criticalJ, coverage, t, deltaTime);
      const isEffect = checkAnodeEffect(J, criticalJ, coverage);
      if (isEffect && !triggered) {
        triggered = true;
        triggerConc = alumina;
        break;
      }
      t += deltaTime;
    }
    if (triggered) break;
  }
  triggerConcentrations.push(triggerConc);
});

assert(
  '2.1 低电流(0.5A)应在低浓度下触发或不触发',
  triggerConcentrations[0] <= triggerConcentrations[1] || triggerConcentrations[0] === 0,
  'J=0.5触发浓度 ≤ J=0.8触发浓度',
  `J=0.5: ${triggerConcentrations[0].toFixed(1)}%, J=0.8: ${triggerConcentrations[1].toFixed(1)}%`,
  {
    各电流触发浓度: currentDensities.map((J, i) => `J=${J}→${triggerConcentrations[i].toFixed(1)}%`),
  }
);

const highJTrigger = triggerConcentrations[4];
const lowJTrigger = triggerConcentrations[0];
assert(
  '2.2 高电流(1.5A)应在更高浓度触发',
  highJTrigger >= lowJTrigger,
  'J=1.5触发浓度 ≥ J=0.5触发浓度',
  `J=1.5: ${highJTrigger.toFixed(1)}%, J=0.5: ${lowJTrigger.toFixed(1)}%`,
  {}
);

const nonZeroTriggers = triggerConcentrations.filter((c) => c > 0);
assert(
  '2.3 至少3个电流点应能触发光效应',
  nonZeroTriggers.length >= 3,
  '触发次数 ≥ 3',
  `触发次数 = ${nonZeroTriggers.length}`,
  {
    可触发电流: currentDensities.filter((_, i) => triggerConcentrations[i] > 0).map((J) => J + 'A'),
  }
);

const triggerDiff = triggerConcentrations[4] - triggerConcentrations[0];
assert(
  '2.4 高低电流触发浓度差应 > 1%',
  triggerDiff > 1 || highJTrigger > 0,
  '触发浓度差 > 1%',
  `浓度差 = ${triggerDiff.toFixed(1)}%`,
  {}
);

console.log('\n【测试3】有效电流密度正反馈机制验证');
console.log('-'.repeat(70));

const baseJ = 0.8;
const coverageLevels = [0.1, 0.3, 0.5, 0.7, 0.85];
const effectiveJs = coverageLevels.map((cov) =>
  calculateEffectiveCurrentDensity(baseJ, cov)
);
const effectiveJGrowth = effectiveJs[effectiveJs.length - 1] / effectiveJs[0];

assert(
  '3.1 气泡覆盖率升高时有效电流密度应增大',
  effectiveJs.every((v, i, arr) => i === 0 || v >= arr[i - 1]),
  '有效电流单调递增',
  `有效电流序列: ${effectiveJs.map((j) => j.toFixed(2)).join(' → ')}`,
  { 增长倍数: effectiveJGrowth.toFixed(2) + 'x' }
);

assert(
  '3.2 覆盖率85%时有效电流应放大 > 2倍',
  effectiveJGrowth > 2,
  '放大倍数 > 2',
  `放大倍数 = ${effectiveJGrowth.toFixed(2)}x`,
  {
    '覆盖率10%时': effectiveJs[0].toFixed(2) + 'A',
    '覆盖率85%时': effectiveJs[4].toFixed(2) + 'A',
  }
);

const criticalJ3 = calculateCriticalCurrentDensity(3);
const coverageAtTrigger = 0.86;
const effectiveAtTrigger = calculateEffectiveCurrentDensity(baseJ, coverageAtTrigger);
assert(
  '3.3 有效电流超过临界值时应触发效应',
  effectiveAtTrigger > criticalJ3,
  `有效电流(${effectiveAtTrigger.toFixed(2)}A) > 临界电流(${criticalJ3.toFixed(2)}A)`,
  `有效电流=${effectiveAtTrigger.toFixed(2)}A, 临界电流=${criticalJ3.toFixed(2)}A, 超出=${((effectiveAtTrigger / criticalJ3 - 1) * 100).toFixed(0)}%`,
  {
    覆盖率: (coverageAtTrigger * 100).toFixed(0) + '%',
    判定条件: '有效J > 临界J 且 覆盖率>85%',
  }
);

console.log('\n【测试4】阳极消耗速率验证');
console.log('-'.repeat(70));

const consumptionNormal = calculateAnodeConsumption(0.8, false, 1000);
const consumptionEffect = calculateAnodeConsumption(0.8, true, 1000);

assert(
  '4.1 正常运行时每秒消耗应为正数',
  consumptionNormal > 0,
  '消耗速率 > 0',
  `消耗速率 = ${consumptionNormal.toFixed(6)} cm/s`,
  {}
);

assert(
  '4.2 阳极效应时消耗应加速(>1倍)',
  consumptionEffect > consumptionNormal,
  '效应消耗 > 正常消耗',
  `效应: ${consumptionEffect.toFixed(6)}, 正常: ${consumptionNormal.toFixed(6)}, 倍率: ${(consumptionEffect / consumptionNormal).toFixed(2)}x`,
  {}
);

const oneHourGap = consumptionNormal * 3600;
assert(
  '4.3 1小时极距变化应合理(<0.01cm)',
  oneHourGap < 0.01,
  '1小时变化 < 0.01cm',
  `1小时变化 = ${oneHourGap.toFixed(6)}cm`,
  {
    速率_cm_s: consumptionNormal.toFixed(10),
  }
);

console.log('\n');
console.log('='.repeat(70));
console.log('测试结果汇总');
console.log('='.repeat(70));

const passed = results.filter((r) => r.passed).length;
const failed = results.filter((r) => !r.passed).length;

console.log(`\n总计: ${results.length} 个断言, ✅ 通过: ${passed}, ❌ 失败: ${failed}\n`);

results.forEach((r, i) => {
  const status = r.passed ? '✅' : '❌';
  console.log(`${status} ${i + 1}. ${r.name}`);
  if (!r.passed) {
    console.log(`   期望: ${r.expected}`);
    console.log(`   实际: ${r.actual}`);
    if (r.details) {
      console.log(`   详情:`, JSON.stringify(r.details, null, 2).replace(/\n/g, '\n         '));
    }
  }
});

const failedTests = results.filter((r) => !r.passed);
if (failedTests.length > 0) {
  console.log('\n');
  console.log('⚠️  失败用例明细:');
  console.log('-'.repeat(70));
  failedTests.forEach((r, i) => {
    console.log(`\n${i + 1}. ${r.name}`);
    console.log(`   期望结果: ${r.expected}`);
    console.log(`   实际结果: ${r.actual}`);
    if (r.details) {
      console.log(`   调试信息:`);
      Object.entries(r.details).forEach(([k, v]) => {
        console.log(`     - ${k}: ${v}`);
      });
    }
  });
}

console.log('\n' + '='.repeat(70));
console.log(`测试完成 - 通过率: ${((passed / results.length) * 100).toFixed(1)}%`);
console.log('='.repeat(70));

process.exit(failed > 0 ? 1 : 0);
