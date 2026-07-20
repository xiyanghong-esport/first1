'use client';

import dynamic from 'next/dynamic';

// 动态导入地图组件，禁用 SSR（Leaflet 需要浏览器环境）
const ChinaMap = dynamic(() => import('@/components/ChinaMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-gray-50">
      <div className="flex flex-col items-center gap-4">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
        <p className="text-gray-600">正在加载地图...</p>
      </div>
    </div>
  ),
});

export default function Home() {
  return (
    <div className="flex h-screen flex-col">
      {/* 顶部导航栏 */}
      <header className="flex h-14 items-center justify-between border-b bg-white px-4 shadow-sm">
        <div className="flex items-center gap-3">
          <svg
            className="h-6 w-6 text-blue-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
            />
          </svg>
          <h1 className="text-lg font-semibold text-gray-800">躺平地图</h1>
        </div>
        <div className="hidden text-sm text-gray-500 md:block">
          241个低成本躺平地点 · 点击查看详情 · 滚轮缩放 · 拖拽移动
        </div>
      </header>

      {/* 地图主体 */}
      <main className="flex-1">
        <ChinaMap />
      </main>
    </div>
  );
}