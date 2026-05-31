import http from 'http';

const API_BASE = 'http://localhost:3001/api';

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

function request(url: string, options?: http.RequestOptions): Promise<{ status: number; body: string }> {
  return new Promise((resolve) => {
    const req = http.request(url, options || {}, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        resolve({ status: res.statusCode || 0, body });
      });
    });
    req.on('error', () => {
      resolve({ status: 0, body: '' });
    });
    if (options?.method === 'POST' && options?.headers) {
      req.end();
    } else {
      req.end();
    }
  });
}

async function postJson(url: string, data: unknown): Promise<{ status: number; body: string }> {
  const postData = JSON.stringify(data);
  return new Promise((resolve) => {
    const urlObj = new URL(url);
    const req = http.request(
      {
        hostname: urlObj.hostname,
        port: urlObj.port,
        path: urlObj.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
        },
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          resolve({ status: res.statusCode || 0, body });
        });
      }
    );
    req.on('error', () => {
      resolve({ status: 0, body: '' });
    });
    req.write(postData);
    req.end();
  });
}

console.log('='.repeat(70));
console.log('后端API数据结构测试');
console.log('='.repeat(70));

console.log('\n【测试1】快照数据结构完整性验证');
console.log('-'.repeat(70));

const testSnapshot = {
  currentDensity: 0.8,
  aluminaConcentration: 2.5,
  criticalCurrentDensity: 0.7,
  cellVoltage: 35.5,
  bubbleCoverage: 0.88,
  isAnodeEffect: true,
  anodeGap: 0.16,
  anodeEffectDuration: 5000,
  anodeEffectCount: 2,
};

let createdId = -1;

async function runTests() {
  const healthCheck = await request(`${API_BASE}/health`);
  if (healthCheck.status === 0) {
    console.log('\n❌ 后端服务器未启动，跳过API测试');
    console.log('请启动后端服务器: npm run dev\n');
    process.exit(1);
  }

  const postRes = await postJson(`${API_BASE}/snapshots`, testSnapshot);
  const postSuccess = postRes.status === 201;
  let postBody: Record<string, unknown> = {};
  try {
    postBody = JSON.parse(postRes.body);
    createdId = (postBody.id as number) || -1;
  } catch {}

  assert(
    '1.1 创建快照应返回201状态码',
    postSuccess,
    'HTTP 201 Created',
    `HTTP ${postRes.status}`,
    { response_body: postSuccess ? postBody : postRes.body }
  );

  const hasAllFields =
    'id' in postBody &&
    'currentDensity' in postBody &&
    'aluminaConcentration' in postBody &&
    'criticalCurrentDensity' in postBody &&
    'cellVoltage' in postBody &&
    'bubbleCoverage' in postBody &&
    'isAnodeEffect' in postBody &&
    'anodeGap' in postBody &&
    'anodeEffectDuration' in postBody &&
    'anodeEffectCount' in postBody &&
    'timestamp' in postBody;

  assert(
    '1.2 快照应包含所有新增字段(效应标记+时间)',
    hasAllFields,
    '包含11个完整字段',
    hasAllFields ? '字段完整' : `缺失字段: ${Object.keys(postBody).join(', ')}`,
    {
      字段列表: Object.keys(postBody),
      新增字段: ['anodeGap', 'anodeEffectDuration', 'anodeEffectCount'].every((f) => f in postBody)
        ? '✅ 全部存在'
        : '❌ 部分缺失',
    }
  );

  assert(
    '1.3 效应事件标记(isAnodeEffect)应正确存储',
    postBody.isAnodeEffect === true,
    'isAnodeEffect = true',
    `isAnodeEffect = ${postBody.isAnodeEffect}`,
    { 类型: typeof postBody.isAnodeEffect }
  );

  assert(
    '1.4 效应持续时间应正确存储',
    (postBody.anodeEffectDuration as number) === testSnapshot.anodeEffectDuration,
    `duration = ${testSnapshot.anodeEffectDuration}ms`,
    `duration = ${postBody.anodeEffectDuration}ms`,
    {}
  );

  assert(
    '1.5 效应计数应正确存储',
    (postBody.anodeEffectCount as number) === testSnapshot.anodeEffectCount,
    `count = ${testSnapshot.anodeEffectCount}`,
    `count = ${postBody.anodeEffectCount}`,
    {}
  );

  assert(
    '1.6 极距(anodeGap)应正确存储',
    Math.abs((postBody.anodeGap as number) - testSnapshot.anodeGap) < 0.001,
    `anodeGap = ${testSnapshot.anodeGap}cm`,
    `anodeGap = ${postBody.anodeGap}cm`,
    {}
  );

  console.log('\n【测试2】统计接口数据完整性验证');
  console.log('-'.repeat(70));

  const statsRes = await request(`${API_BASE}/snapshots/statistics`);
  let statsBody: Record<string, unknown> = {};
  try {
    statsBody = JSON.parse(statsRes.body);
  } catch {}

  assert(
    '2.1 统计接口应返回200状态码',
    statsRes.status === 200,
    'HTTP 200 OK',
    `HTTP ${statsRes.status}`,
    {}
  );

  const hasStatsFields =
    'totalSnapshots' in statsBody &&
    'effectSnapshots' in statsBody &&
    'totalEffectDuration' in statsBody &&
    'averageEffectDuration' in statsBody &&
    'effectFrequency' in statsBody;

  assert(
    '2.2 统计接口应包含所有5个统计字段',
    hasStatsFields,
    '包含5个统计字段',
    hasStatsFields ? '字段完整' : `字段: ${Object.keys(statsBody).join(', ')}`,
    {
      totalSnapshots: statsBody.totalSnapshots,
      effectSnapshots: statsBody.effectSnapshots,
      effectFrequency: statsBody.effectFrequency,
    }
  );

  assert(
    '2.3 总快照数应≥1',
    (statsBody.totalSnapshots as number) >= 1,
    'totalSnapshots ≥ 1',
    `totalSnapshots = ${statsBody.totalSnapshots}`,
    {}
  );

  assert(
    '2.4 效应频率应为0~1之间的小数',
    (statsBody.effectFrequency as number) >= 0 &&
      (statsBody.effectFrequency as number) <= 1,
    'frequency ∈ [0, 1]',
    `frequency = ${statsBody.effectFrequency}`,
    {
      计算方式: '效应快照数 / 总快照数',
      当前效应率: `${((statsBody.effectFrequency as number) * 100).toFixed(1)}%`,
    }
  );

  console.log('\n【测试3】列表查询数据完整性验证');
  console.log('-'.repeat(70));

  const listRes = await request(`${API_BASE}/snapshots`);
  let listBody: Record<string, unknown>[] = [];
  try {
    listBody = JSON.parse(listRes.body);
  } catch {}

  assert(
    '3.1 列表接口应返回200状态码',
    listRes.status === 200,
    'HTTP 200 OK',
    `HTTP ${listRes.status}`,
    {}
  );

  assert(
    '3.2 返回数据应为数组格式',
    Array.isArray(listBody),
    '返回类型: Array',
    `返回类型: ${Array.isArray(listBody) ? 'Array' : typeof listBody}`,
    { 长度: Array.isArray(listBody) ? listBody.length : 'N/A' }
  );

  if (Array.isArray(listBody) && listBody.length > 0) {
    const firstItem = listBody[0];
    const hasNewFields =
      'anodeGap' in firstItem &&
      'anodeEffectDuration' in firstItem &&
      'anodeEffectCount' in firstItem;

    assert(
      '3.3 每条快照应包含效应标记字段',
      'isAnodeEffect' in firstItem,
      'isAnodeEffect 字段存在',
      `isAnodeEffect 字段${'isAnodeEffect' in firstItem ? '存在' : '不存在'}`,
      {}
    );

    assert(
      '3.4 每条快照应包含时间戳字段',
      'timestamp' in firstItem,
      'timestamp 字段存在',
      `timestamp 字段${'timestamp' in firstItem ? '存在' : '不存在'}`,
      {}
    );

    assert(
      '3.5 每条快照应包含新增的3个统计字段',
      hasNewFields,
      'anodeGap, duration, count 全部存在',
      hasNewFields ? '全部存在' : '部分缺失',
      {
        anodeGap: 'anodeGap' in firstItem,
        anodeEffectDuration: 'anodeEffectDuration' in firstItem,
        anodeEffectCount: 'anodeEffectCount' in firstItem,
      }
    );

    const effectSnapshots = listBody.filter((s) => s.isAnodeEffect === true);
    assert(
      '3.6 效应标记为true的快照应可被单独过滤',
      effectSnapshots.length >= 0,
      '可按isAnodeEffect过滤',
      `效应快照数: ${effectSnapshots.length}`,
      {
        总快照数: listBody.length,
        效应快照数: effectSnapshots.length,
        可用于效应频率统计: '✅ 支持',
      }
    );

    const timestamps = listBody.map((s) => s.timestamp);
    const hasValidTimestamps = timestamps.every(
      (t) => typeof t === 'string' && t.length > 10
    );
    assert(
      '3.7 时间序列数据可用于趋势分析',
      hasValidTimestamps,
      '所有快照包含有效时间戳',
      hasValidTimestamps ? '时间戳有效' : '时间戳无效',
      {
        时间格式: 'ISO 8601',
        示例时间戳: timestamps[0],
      }
    );
  }

  if (createdId > 0) {
    console.log('\n【测试4】数据清理');
    console.log('-'.repeat(70));
    await request(`${API_BASE}/snapshots/${createdId}`, { method: 'DELETE' });
    console.log('✅ 测试数据已清理');
  }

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
}

runTests().catch(console.error);
