import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export interface LocationData {
  序号: number;
  省份: string;
  所在城市: string;
  市县区镇: string;
  精准位置: string;
  地点小区: string;
  最低房价: string;
  最低租金: string;
  性质: string;
  景观: string;
  三甲医院: string;
  交通情况: string;
  宜居程度: string;
  适合人群: string;
  是否有考察: string;
  气候特点: string;
  夏季温度湿度: string;
  冬季温度湿度: string;
  一句话感受: string;
  缺点: string;
  备注: string;
  经度: number;
  纬度: number;
}

// 解析 CSV 行
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  
  return result;
}

// 解析 CSV 文件
function parseCSV(content: string): LocationData[] {
  const lines = content.split('\n').filter(line => line.trim());
  if (lines.length < 2) return [];
  
  const headers = parseCSVLine(lines[0]);
  const data: LocationData[] = [];
  
  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    if (values.length < 23) continue; // 确保有足够的字段
    
    const lng = parseFloat(values[21]);
    const lat = parseFloat(values[22]);
    
    // 跳过无效坐标
    if (isNaN(lng) || isNaN(lat)) continue;
    
    data.push({
      序号: parseInt(values[0]) || i,
      省份: values[1] || '',
      所在城市: values[2] || '',
      市县区镇: values[3] || '',
      精准位置: values[4] || '',
      地点小区: values[5] || '',
      最低房价: values[6] || '',
      最低租金: values[7] || '',
      性质: values[8] || '',
      景观: values[9] || '',
      三甲医院: values[10] || '',
      交通情况: values[11] || '',
      宜居程度: values[12] || '',
      适合人群: values[13] || '',
      是否有考察: values[14] || '',
      气候特点: values[15] || '',
      夏季温度湿度: values[16] || '',
      冬季温度湿度: values[17] || '',
      一句话感受: values[18] || '',
      缺点: values[19] || '',
      备注: values[20] || '',
      经度: lng,
      纬度: lat,
    });
  }
  
  return data;
}

export async function GET() {
  try {
    const csvPath = path.join(process.cwd(), 'assets', '躺平6.1.csv');
    const content = fs.readFileSync(csvPath, 'utf-8');
    
    // 处理 BOM
    const cleanedContent = content.replace(/^\ufeff/, '');
    
    const data = parseCSV(cleanedContent);
    
    return NextResponse.json({
      success: true,
      total: data.length,
      data,
    });
  } catch (error) {
    console.error('Error reading CSV:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to read location data' },
      { status: 500 }
    );
  }
}