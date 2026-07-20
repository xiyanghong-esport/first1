import { NextResponse } from 'next/server';

// 中国 GeoJSON 数据源
const CHINA_GEOJSON_URL = 'https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json';

export async function GET() {
  try {
    const response = await fetch(CHINA_GEOJSON_URL, {
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch GeoJSON: ${response.status}`);
    }

    const data = await response.json();

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, max-age=86400', // 缓存 24 小时
      },
    });
  } catch (error) {
    console.error('Error fetching GeoJSON:', error);
    return NextResponse.json(
      { error: 'Failed to fetch map data' },
      { status: 500 }
    );
  }
}