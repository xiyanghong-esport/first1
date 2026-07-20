# AGENTS.md

## 项目概览

可分享的中国地图网站，使用 Leaflet 展示省份边界与省会标注，支持缩放拖拽和响应式布局。同时展示「躺平」地点数据，可视化低成本低生活成本城市。

### 技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4
- **地图库**: Leaflet + React-Leaflet

## 目录结构

```
├── assets/
│   ├── 躺平4.2.csv           # 地点数据（241条）
│   └── readme1.0.md          # 数据字段说明
├── public/                   # 静态资源
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── geojson/
│   │   │   │   └── route.ts  # GeoJSON 数据代理 API
│   │   │   └── locations/
│   │   │       └── route.ts  # 地点数据 API
│   │   ├── globals.css       # 全局样式（含 Leaflet 样式覆盖）
│   │   ├── layout.tsx        # 根布局
│   │   └── page.tsx          # 主页面
│   ├── components/
│   │   ├── ui/               # Shadcn UI 组件库
│   │   └── ChinaMap.tsx      # 地图核心组件
│   ├── data/
│   │   └── provinces.ts      # 省会坐标与颜色配置
│   ├── hooks/
│   ├── lib/
│   └── server.ts
├── DESIGN.md                 # 设计规范
└── package.json
```

## 核心功能

1. **地图展示**：使用高德地图瓦片作为底图，包含道路、高铁、地铁等详细信息
2. **省份边界**：通过 GeoJSON 数据绘制省份多边形，不同颜色区分
3. **地点标注**：在地图上标注 241 个「躺平」地点，支持两种颜色模式：
   - 按性质：空城、旅游度假区、康养小城、老城、特别
   - 按宜居度：高、中、低
4. **交互功能**：
   - 点击地点显示详细信息面板（房价、租金、气候、交通等）
   - 悬停显示地点名称
   - 标准/卫星地图切换
   - 响应式布局

## 数据来源

- GeoJSON 数据：阿里云 DataV API（通过本地 `/api/geojson` 代理）
- 省会坐标：内置数据 `src/data/provinces.ts`
- 地点数据：`assets/躺平4.2.csv`（241个低生活成本城市/小区）

## 开发命令

```bash
# 安装依赖
pnpm install

# 开发模式
pnpm dev

# 构建生产版本
pnpm build

# 运行生产版本
pnpm start
```

## 注意事项

- Leaflet 需要在客户端渲染，使用 `dynamic import` 禁用 SSR
- GeoJSON 数据通过本地 API 代理获取，避免 CORS 问题
- 地图组件使用 `'use client'` 指令
- 地点数据使用 GCJ-02 坐标系（高德地图标准）