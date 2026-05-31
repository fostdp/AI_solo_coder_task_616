## 1. 架构设计

```mermaid
graph TD
    F["前端 React + Vite"] --> B["后端 Express.js"]
    B --> D["SQLite 数据库"]
    F --> C["Canvas 渲染引擎"]
    F --> P["物理计算模块"]
    C --> P
```

## 2. 技术描述
- **前端**：React@18 + TypeScript + TailwindCSS@3 + Vite
- **后端**：Express.js@4 + TypeScript + better-sqlite3
- **状态管理**：Zustand
- **可视化**：原生Canvas 2D API + requestAnimationFrame
- **初始化工具**：vite-init react-express-ts模板

## 3. 路由定义

| 路由 | 用途 |
|-------|---------|
| / | 模拟主页面 |

## 4. API 定义

### 4.1 类型定义
```typescript
// 操作参数快照
interface ParameterSnapshot {
  id: number;
  currentDensity: number;      // A/cm²
  aluminaConcentration: number; // wt%
  criticalCurrentDensity: number;
  cellVoltage: number;
  bubbleCoverage: number;
  isAnodeEffect: boolean;
  timestamp: string;
}

// 模拟状态
interface SimulationState {
  currentDensity: number;
  aluminaConcentration: number;
  criticalCurrentDensity: number;
  cellVoltage: number;
  bubbleCoverage: number;
  isAnodeEffect: boolean;
  time: number;
}
```

### 4.2 API 端点
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/snapshots | 获取所有参数快照 |
| POST | /api/snapshots | 保存新的参数快照 |
| DELETE | /api/snapshots/:id | 删除指定快照 |

## 5. 服务端架构

```mermaid
graph LR
    R["路由层 Routes"] --> S["服务层 Services"]
    S --> D["数据访问层 Repository"]
    D --> DB["SQLite 数据库"]
```

## 6. 数据模型

### 6.1 ER 图
```mermaid
erDiagram
    PARAMETER_SNAPSHOT {
        INTEGER id PK
        REAL current_density
        REAL alumina_concentration
        REAL critical_current_density
        REAL cell_voltage
        REAL bubble_coverage
        INTEGER is_anode_effect
        DATETIME timestamp
    }
```

### 6.2 DDL
```sql
CREATE TABLE IF NOT EXISTS parameter_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  current_density REAL NOT NULL,
  alumina_concentration REAL NOT NULL,
  critical_current_density REAL NOT NULL,
  cell_voltage REAL NOT NULL,
  bubble_coverage REAL NOT NULL,
  is_anode_effect INTEGER NOT NULL DEFAULT 0,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_timestamp ON parameter_snapshots(timestamp);
```

## 7. 物理模型说明

### 7.1 临界电流密度计算
基于氧化铝浓度的简化模型：
- J_critical = k * C_alumina + b
- 其中 k ≈ 0.2, b ≈ 0.3 (简化系数)

### 7.2 气泡覆盖率
- 与电流密度正相关，随时间动态变化
- coverage = 0.1 + 0.6 * (J / J_critical)

### 7.3 槽电压模型
正常状态：U = U0 + IR降
阳极效应：U 突升至 20-50V

### 7.4 阳极效应判定条件
J > J_critical 且 bubble_coverage > 0.85
