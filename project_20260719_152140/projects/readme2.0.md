# 躺平地图项目说明文档（readme 2.0）

> 本文档介绍「低成本躺平地点可视化地图」项目的技术栈、运行方式、相对原始代码的全部改动，以及开发过程中踩过的坑。
> 数据字段含义见同级 `assets/readme1.0.md`（躺平 4.2 数据字段说明）。

---

## 一、项目简介

一个把 **241 个全国低成本「躺平」地点** 在地图上可视化展示的 Web 应用。每个地点用圆点标记，点开可看房价、租金、气候、宜居度、一句话感受等 23 项信息；支持按「性质 / 宜居度」着色、缩放连续放大、右下角比例尺、右上角选「中心点城市」飞入，并已做手机端自适应。

- 坐标系：**GCJ-02（火星坐标系）**，与高德/百度/腾讯/苹果中国地图一致（地图像素与坐标完全对得上）。
- 数据量：241 条记录，覆盖 30+ 省份。
- 当前线上数据文件：`assets/躺平5.1.csv`（详见第四节）。

---

## 二、技术栈与运行方式

| 项 | 内容 |
|---|---|
| 框架 | Next.js 16（App Router）+ React 19 + TypeScript |
| 地图 | Leaflet 1.9 + react-leaflet 5.0.0（已验证与 React 19 兼容） |
| 底图 | 高德瓦片（标准 / 卫星 + 道路标注） |
| 样式 | Tailwind CSS 4 + shadcn/ui |
| 包管理 | **pnpm**（项目 `package.json` 用 `only-allow` 强制，用 npm 会直接报错） |
| 服务端口 | **5000**（非 Next 默认 3000），由自定义 `src/server.ts` 启动 |

### 启动步骤（Windows / Git Bash）

```bash
# 1. 装 pnpm（仅首次，全局装即可，无需管理员）
npm install -g pnpm@9

# 2. 进项目目录
cd projects

# 3. 装依赖
pnpm install

# 4. 启动开发服务器
pnpm dev
# 实际执行：bash ./scripts/dev.sh → PORT=5000 pnpm tsx watch src/server.ts
```

启动后访问 **http://localhost:5000**。

> ⚠️ 冷启动较慢：`tsx watch` 首次编译约 **20 秒** 才打印 `Server listening at http://localhost:5000`。此前的 `curl` 会拿到 `HTTP 000`（连接拒绝），属正常，等一会即可。

---

## 三、目录结构（关键文件）

```
projects/
├── src/
│   ├── server.ts              # 自定义服务入口，监听 5000
│   ├── app/
│   │   ├── api/
│   │   │   ├── locations/route.ts   # 读 assets/躺平5.1.csv → JSON
│   │   │   └── geojson/route.ts     # 省级 GeoJSON
│   │   ├── globals.css
│   │   └── page.tsx             # 页面入口，渲染 <ChinaMap/>
│   ├── components/
│   │   └── ChinaMap.tsx       # 核心组件（本项目主要改动都在这）
│   └── data/
│       ├── provinces.ts        # 省份配色 + 缩放阈值常量
│       └── chinaCities.ts      # 34 省 + 416 市坐标（中心点功能用）
├── assets/
│   ├── 躺平5.1.csv          # 当前数据（被 route.ts 读取）
│   ├── 躺平4.2.csv          # 旧数据（备份，未被读取）
│   └── readme1.0.md         # 数据字段说明
├── scripts/dev.sh             # 清端口 + 启服务
└── readme2.0.md            # 本文档
```

> 注：`chinaCities.ts` 由高德行政区划分接口一次性生成并**固化进仓库**，不依赖 Key、离线可用。

---

## 四、数据来源与处理流程

原始 Excel → 多次清洗/核查 → 最终 CSV 的完整链路：

```
躺平4.1.xlsx
   └─(去装饰行/填合并单元格/清换行)→ 躺平4.2.csv        【项目原始数据，23列】
          │
          └─(高德POI核查，改9条政府中心坐标为真实地点)→ 躺平5.0.xlsx
                   │
                   └─(17条待手动：高德城市级POI + 网页检索补坐标)→ 躺平5.1.xlsx
                            │
                            └─(只同步「相对4.1真挪动>100m的26行」)→ assets/躺平5.1.csv
```

- **route.ts 当前读取 `躺平5.1.csv`**（旧 `躺平4.2.csv` 保留备份，不读取）。
- 同步策略：**只覆盖真正挪动超过 100m 的 26 行坐标 + 17 条备注**，其余 215 行保留项目里可能更准的 4.2 坐标，避免「假差异 70 行」覆盖。
- 坐标精度：小区/景区中心点近似，约 100–500 米，非楼栋级。

---

## 五、相对原始代码的改动清单

> 下面「原始」指本助手介入前的项目状态，「改动」是本次陆续所做。

### 1. 缩放 ≥ 6 隐藏省份填充色（`provinces.ts` + `ChinaMap.tsx`）
- 原始：`ZOOM_THRESHOLDS` 无 `FILL_HIDE_ZOOM`。
- 改动：新增 `FILL_HIDE_ZOOM: 6`；`geoJsonStyle` 与 hover 处理在 `currentZoom >= 6` 时 `fillOpacity: 0`，只保留边界线，避免放大后省份色块遮挡高德底图。

### 2. 修复「点击地点不弹详情面板」（核心改动）
- 原始 Bug：放大后能看到点，但点不中——省份 GeoJSON 的 SVG 多边形盖在标记点上方，拦截了点击。
- 改动：新增 `<Pane name="markerTop" style={{zIndex:600}}>`，给 `<CircleMarker pane="markerTop">`，使标记点始终位于省份层之上、可正常点击。省份 hover 高亮仍可用。
- ⚠️ 这一步的**副作用及后续修复见第六节 B**（一度引入卡顿 + `_source` 报错）。

### 3. 标记点随缩放连续平滑放大（`ChinaMap.tsx`）
- 原始：`radius = currentZoom >= 6 ? 8 : 5`（写死，偏小且跳变）。
- 改动：`getMarkerRadius(zoom) = clamp(4 + (zoom-3)*2.0, 5, 28)`，半径随缩放线性连续增长（z=8≈14、z=11≈20、z=13≈24、z=18 封顶 28）。

### 4. 右下角比例尺 + 缩放级别徽标
- 原始：无。
- 改动：`<ScaleControl position="bottomright" metric imperial={false} maxWidth={120}/>`；绝对定位 `Z{currentZoom}` 徽标放在比例尺上方。

### 5. 默认颜色模式改为「按宜居度」
- 原始：`colorMode` 初始 `'type'`。
- 改动：初始 `'livability'`，刷新后默认按 绿/黄/红（高/中/低）着色。

### 6. 中心点城市功能（红星 + 省/市两级联动）
- 原始：无中心点功能；曾有一个基于数据汇总城市的 `cities`（**拼写错误**，应为 cities）`useMemo`。
- 改动：
  - 图标：红心 `divIcon` → 红星 `starIcon`（SVG 五角星 `fill=#ef4444` + 白描边 + 阴影）。
  - 数据源：删除 `cities` 汇总，改用 `CHINA_PROVINCES`（`chinaCities.ts`，34 省 + 416 市，高德行政区接口生成）。
  - 交互：右上角「省 → 市」两级联动 `<select>`，选中后 `MapController`（`useMap` + `flyTo`）平滑飞入并落红星。
  - 布局：选择器从**左上**移到**右上**控制面板；详情面板相应从右上移回**左上**。

### 7. 手机端自适应
- 新增 `panelOpen`（默认 **true**，中心点模块手机上默认展开）、`legendOpen`（默认 **false**，图例默认隐藏）。
- 桌面端（≥`md` 768px）两者均常显；手机端用浮动按钮展开：
  - 右上角齿轮按钮（`md:hidden`）展开控制面板，面板内「×」收起；面板加 `max-h-[80vh] overflow-y-auto` 防超高。
  - 左下角「图例」按钮展开图例，图例内「×」收起。
- 详情面板加 `max-w-[calc(100vw-2rem)]`，窄屏不溢出。

### 8. 关闭默认归属信息控件（`MapContainer`）
- 原始：Leaflet 默认 attribution 控件（左下角黑底白字「N」指北针/归属栏）与图例重叠。
- 改动：`MapContainer` 加 `attributionControl={false}`，并移除 `TileLayer` 的 `attribution="高德地图"`。

### 9. 数据接口切换
- `route.ts`：`path.join(cwd,'assets','躺平4.2.csv')` → `'躺平5.1.csv'`；同时保留 BOM 处理（`content.replace(/^\ufeff/,'')`）。

---

## 六、一路踩过的坑（重点）

### A. 端口 5000 的「幽灵进程」
**现象**：改完代码重启 `pnpm dev` 反复报 `EADDRINUSE :::5000` 或 `.next/dev/lock` 被占（"another instance running"）。
**根因**：跨会话的后台 dev 任务会被系统回收，但其 `node` 子进程残留并继续占用 5000 端口；而 Git Bash 沙箱里 `ss`/`fuser`/`pkill` **看不到/杀不掉**真实的 Windows 监听进程，`dev.sh` 却报「Port 5000 is free」——False Positive。
**可靠杀法（定稿）**：
```bash
# 1. 找到真正 LISTENING 的 PID
netstat -ano | grep -i ":5000"
# 2. 用 taskkill 强杀（注意参数写法）
MSYS_NO_PATHCONV=1 taskkill /PID <上面查到的PID> /F
# 3. 复查 5000 已释放，再 pnpm dev
```
**坑中点**：
- `cmd /c` 被安全策略拦截，不可用。
- `taskkill //PID`（双斜杠）会被拒；必须 `/PID`。
- `MSYS_NO_PATHCONV=1` 必加，否则 Git Bash 会把 `/PID` 当路径改写导致失败。
- PowerShell 工具在本环境只回显、不执行命令，勿依赖。

### B. GeoJSON 用 `key` 强制重挂 → 卡顿 + `_source` 空引用（最贵的一坑）
**现象**：项目「慢死了」，浏览器控制台报 `TypeError: Cannot set properties of null (setting '_source')`。
**根因**：第五节第 2 步为修复点击 Bug，曾给 `<GeoJSON key={`geo-${currentZoom}`}>` 挂了随缩放变化的 `key`。后果：
- **卡顿**：每缩放一级，整个中国省级 GeoJSON（34 个省、几千个坐标点的 SVG 多边形）被整体卸载再重建 → CPU 拉满。
- **`_source` 报错**：图层在交互中被反复卸载/重建，Leaflet 在拆卸时去给一个已被置空的图层设 `_source` 属性 → 空引用异常。
- CSV 更换与红星都**不是**元凶（241 行、只改 26 行坐标、1 个 Marker，开销可忽略）。
**修复**：
- 删除该 `key`，省份图层**只挂载一次**。
- 新增 `geoJsonRef` + `useEffect([currentZoom])`，缩放时**就地 `eachLayer().setStyle()`** 刷新分色，不再重挂。
- 新增 `currentZoomRef`（useRef），hover 回调改读 `currentZoomRef.current`（避免闭包拿到过期缩放值）；`ZoomListener` 同步更新 ref 与 state。
- 去掉「`currentZoom>=6` 才绑 Tooltip」的条件渲染——它在跨过 6 级时会一次性挂载 241 个 Tooltip 造成卡顿尖峰，改为 Tooltip 始终按需 hover 显示（`permanent={false}`，仅 hover 时出现）。
**教训**：react-leaflet 中**绝不能用随状态变化的 `key` 去重挂地图图层**（GeoJSON / Marker 等），要改样式就用 `ref` + `setStyle` 就地更新，否则既卡又会触发 `_source` 空引用。

### C. 高德坐标核查（数据 4.0 → 5.1 阶段）
- **行政降级假修正**：地理编码 `v3/geocode/geo` 找不到具体小区时，会「降级」返回市/区县中心坐标。直接采纳会把「政府中心」修正成「政府中心」（假修正）。**必须过滤 `level ∈ {省,市,区县,乡镇}` 的结果。**
- **同名异地漂移**：不能「原坐标偏离 POI >X km 就替换」——同名异地 POI 会把点挪到上百/上千公里外（实测过 1866 km）。
- **跨省错配**：POI 搜索 `v5/place/text` 的省份字段可能缺失；若 `province_ok` 对缺失省份返回 True → 跨省错配（如大连→昆明）。**POI 缺省份或省份不符必须直接拒绝。**
- **最终 v4 规则**：仅当「原坐标落在政府中心 250m 内」+「高德 POI 搜到同省同名真实地点」+「新点离原点 ≤200km」才替换；其余保留，搜不到同省 POI 的政府中心行列为「待手动」。
- **v6 省份校验误杀**：初版写死「结果必须含省名」→ 误拒序号 197（高德只回「吉安市」不含「江西省」）。改为「城市名出现在结果即放行」（城市名更具体，足以拦跨省）。

### D. 列名与索引
- 表头是「地点/小区」（斜杠），不是「地点小区」。
- CSV 列索引（0 起）：备注 = 20、经度 = 21、纬度 = 22。route.ts 解析时按此索引取值。
- 行首可能带 UTF-8 BOM，需 `replace(/^\ufeff/,'')` 再解析。

### E. 表头行位置
- 原始 `躺平4.1.xlsx` 表头在第 3 行、数据第 4 行起；CSV 化后表头变第 1 行。脚本读取需对应调整。

### F. pnpm 强制
- `package.json` 用 `only-allow` 锁死 pnpm，用 `npm install` 会直接失败。首次需 `npm i -g pnpm@9`。

### G. react-leaflet 5 + React 19 兼容性
- 本项目 `react-leaflet@5.0.0` + `react@19.2.3` + `react-dom@19.2.3` **工作正常**。
- 之前怀疑的 `_source` 报错**不是**版本问题，而是第六节 B 的 `key` 重挂导致（修掉后消失）。

---

## 七、当前功能一览

| 功能 | 说明 |
|---|---|
| 241 个地点标记 | 圆点随缩放连续放大（z=4≈6px → z=18 封顶 28px） |
| 着色模式 | 按「性质」或「宜居度（绿/黄/红）」，默认宜居度 |
| 省份分色 | 缩放 ≥6 自动隐藏填充、只留边界线 |
| 点击详情 | 点标记弹左上详情面板（房价/租金/气候/宜居度/感受/缺点…） |
| 中心点城市 | 右上角省+市两级联动，飞入并落红星 |
| 比例尺 | 右下角公制比例尺 + Z 级徽标 |
| 地图样式 | 标准 / 卫星（卫星叠加道路标注） |
| 手机端 | 中心点模块默认展开、图例默认隐藏，浮动按钮按需展开；详情面板防溢出 |

---

## 八、注意事项 / 待办

1. **高德 Key**：数据核查阶段用的高德 Web 服务 Key 由用户直接提供，从未写入文件/记忆；如仍生效，建议用户在控制台重置。
2. **数据精度**：坐标为小区/景区中心点近似（100–500m），房价/租金为网络参考价，宜居度等为主观描述，仅作参考。
3. **跨会话重启**：后台 dev 服务会被回收，重开浏览器若连不上，按第六节 A 杀掉 5000 残留进程再 `pnpm dev`。
4. **残留脚本**：工作区 `geocode_fix_v1~v6.py`、`坐标核查报告_v*.md` 等为数据核查中间产物，可清理；`chinaCities.ts` 已固化，无需重跑。

---

_文档版本：2.0 ｜ 整理日期：2026-07-20 ｜ 覆盖：项目启动至移动端适配、坐标核查、卡顿与 `_source` 报错修复全过程_
