import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: '躺平地图 | 低成本躺平地点可视化',
    template: '%s | 躺平地图',
  },
  description: '241个全国低成本躺平地点可视化地图，支持按性质/宜居度着色、缩放查看详情',
  keywords: ['躺平', '低成本城市', '中国地图', '地点可视化', 'Leaflet', '房价租金'],
  authors: [{ name: '躺平地图' }],
  openGraph: {
    title: '躺平地图 | 低成本躺平地点可视化',
    description: '241个全国低成本躺平地点可视化地图，支持按性质/宜居度着色、缩放查看详情',
    type: 'website',
    locale: 'zh_CN',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className={`antialiased`}>
        {children}
      </body>
    </html>
  );
}