'use client';

import { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Marker, Popup, Pane, ScaleControl, useMap, useMapEvents, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import { provinceColors, ZOOM_THRESHOLDS } from '@/data/provinces';
import { CHINA_PROVINCES } from '@/data/chinaCities';

// 中国 GeoJSON 数据源
const CHINA_GEOJSON_URL = '/api/geojson';

// 地点数据类型
interface LocationData {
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

// 高德地图瓦片图层配置
const GAODE_LAYERS = {
  normal: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
  satellite: 'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
  road: 'https://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}',
};

// 缩放监听组件
function ZoomListener({ onZoomChange }: { onZoomChange: (zoom: number) => void }) {
  const map = useMap();
  
  useMapEvents({
    zoomend: () => {
      onZoomChange(map.getZoom());
    },
  });
  
  return null;
}

// GeoJSON 样式
const geoJsonStyle = (feature: GeoJSON.Feature | undefined, currentZoom: number): L.PathOptions => {
  const provinceName = feature?.properties?.name || '';
  const color = provinceColors[provinceName] || '#CCCCCC';
  // 缩放达到 FILL_HIDE_ZOOM 后不再填充省份分色，只保留边界线，避免遮挡底图
  const hideFill = currentZoom >= ZOOM_THRESHOLDS.FILL_HIDE_ZOOM;
  return {
    fillColor: color,
    weight: hideFill ? 2 : 1,
    opacity: 1,
    color: '#333',
    fillOpacity: hideFill ? 0 : 0.5,
  };
};

// 根据性质获取颜色
const getColorByType = (性质: string): string => {
  if (性质.includes('空城')) return '#FF6B6B';
  if (性质.includes('旅游度假')) return '#4ECDC4';
  if (性质.includes('康养')) return '#45B7D1';
  if (性质.includes('老城')) return '#96CEB4';
  if (性质.includes('特别')) return '#FFEAA7';
  return '#DDA0DD';
};

// 解析价格字段：'约9.8W/套（14.54W/套）' → { display: '约9.8W/套', aiCheck: '14.54W/套' }
const parsePrice = (price: string | undefined): { display: string; aiCheck: string | null } => {
  if (!price) return { display: '-', aiCheck: null };
  const match = price.match(/(.+?)（(.+?)）/);
  if (match) {
    return { display: match[1].trim(), aiCheck: match[2].trim() };
  }
  return { display: price, aiCheck: null };
};

// 根据宜居程度获取颜色
const getColorByLivability = (宜居程度: string): string => {
  if (宜居程度 === '高') return '#10B981';
  if (宜居程度 === '中') return '#F59E0B';
  if (宜居程度 === '低') return '#EF4444';
  return '#6B7280';
};

// 标记点半径：随缩放级别「连续平滑」放大（线性），避免分档跳变
// 公式：半径 = 4 + (zoom-3)*2.0，并夹在 [5, 28] 之间防止过大/过小
// 高德瓦片在纬度 35° 附近约 z=8 显示 50km、z=11 显示 5km，这两档会明显变大
const getMarkerRadius = (zoom: number): number => {
  const radius = 4 + (zoom - 3) * 2.0;
  return Math.min(Math.max(radius, 5), 28);
};

// 中心点红星图标（GCJ-02 坐标系下直接用经纬度即可）
const starIcon = L.divIcon({
  className: 'center-star-icon',
  html: '<svg viewBox="0 0 24 24" width="30" height="30" style="filter: drop-shadow(0 1px 2px rgba(0,0,0,0.45));"><path fill="#ef4444" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round" d="M12 2l2.95 6.06 6.61.96-4.78 4.66 1.13 6.58L12 17.9l-5.91 3.36 1.13-6.58L2.44 9.02l6.61-.96L12 2z"/></svg>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

// 监听中心点变化，平滑飞到所选城市
function MapController({ center }: { center: { name: string; lat: number; lng: number; key: string } | null }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.flyTo([center.lat, center.lng], Math.max(map.getZoom(), 7), { duration: 1.2 });
    }
  }, [center, map]);
  return null;
}

export default function ChinaMap() {
  const [geoData, setGeoData] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [locations, setLocations] = useState<LocationData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentZoom, setCurrentZoom] = useState(4);
  const [selectedLocation, setSelectedLocation] = useState<LocationData | null>(null);
  const [mapStyle, setMapStyle] = useState<'normal' | 'satellite'>('normal');
  const [colorMode, setColorMode] = useState<'type' | 'livability'>('livability');
  const [centerPoint, setCenterPoint] = useState<{ name: string; lat: number; lng: number; key: string } | null>(null);
  // 中心点两级选择（省 + 市，覆盖全国任意城市）
  const [centerProv, setCenterProv] = useState<string>('');
  const [centerCity, setCenterCity] = useState<string>('');

  // 当前缩放的实时引用：供图层事件回调读取，避免闭包拿到过期值导致样式错乱
  const currentZoomRef = useRef(currentZoom);
  // 省份图层引用：用于缩放时「就地刷新样式」，而不是靠 key 重挂整个 GeoJSON
  const geoJsonRef = useRef<L.GeoJSON>(null);

  // 移动端：中心点控制面板默认展开，图例默认收起；桌面端两者均常显
  const [panelOpen, setPanelOpen] = useState(true);
  const [legendOpen, setLegendOpen] = useState(false);

  // 加载数据
  useEffect(() => {
    Promise.all([
      fetch(CHINA_GEOJSON_URL).then(r => r.json()),
      fetch('/api/locations').then(r => r.json())
    ])
      .then(([geoJsonData, locationData]) => {
        setGeoData(geoJsonData);
        if (locationData.success) {
          setLocations(locationData.data);
        }
        setIsLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load data:', err);
        setError('无法加载数据，请稍后重试');
        setIsLoading(false);
      });
  }, []);

  // 缩放变化时「就地」刷新省份分色样式：避免用 key 重挂 GeoJSON 带来的卡顿
  // 与 React-Leaflet 图层反复卸载导致的 _source 空引用报错
  useEffect(() => {
    const gj = geoJsonRef.current;
    if (!gj) return;
    gj.eachLayer((layer) => {
      const path = layer as L.Path;
      const feature = (layer as unknown as { feature?: GeoJSON.Feature }).feature;
      path.setStyle(geoJsonStyle(feature, currentZoom));
    });
  }, [currentZoom]);

  // 处理省份点击
  const onEachFeature = (feature: GeoJSON.Feature, layer: L.Layer) => {
    layer.on({
      mouseover: (e: L.LeafletMouseEvent) => {
        const target = e.target as L.Path;
        const hideFill = currentZoomRef.current >= ZOOM_THRESHOLDS.FILL_HIDE_ZOOM;
        target.setStyle({
          weight: 3,
          // 缩放达到阈值后即使悬停也不填充，保持一致
          fillOpacity: hideFill ? 0 : 0.7,
        });
        target.bringToFront();
      },
      mouseout: (e: L.LeafletMouseEvent) => {
        const target = e.target as L.Path;
        const provinceName = feature.properties?.name || '';
        const color = provinceColors[provinceName] || '#CCCCCC';
        const hideFill = currentZoomRef.current >= ZOOM_THRESHOLDS.FILL_HIDE_ZOOM;
        target.setStyle({
          fillColor: color,
          weight: hideFill ? 2 : 1,
          fillOpacity: hideFill ? 0 : 0.5,
        });
      },
    });
  };

  // 根据颜色模式获取点颜色
  const getPointColor = (location: LocationData) => {
    return colorMode === 'type' 
      ? getColorByType(location.性质)
      : getColorByLivability(location.宜居程度);
  };

  if (error) {
    return (
      <div className="flex h-full min-h-[400px] items-center justify-center bg-red-50">
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full min-h-[400px]">
      {/* 加载状态 */}
      {isLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80">
          <div className="flex flex-col items-center gap-4">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
            <p className="text-gray-600">正在加载地图...</p>
          </div>
        </div>
      )}

      {/* 地图容器 */}
      {!isLoading && geoData && (
        <MapContainer
          center={[35.8617, 104.1954]}
          zoom={4}
          minZoom={3}
          maxZoom={18}
          className="h-full w-full"
          scrollWheelZoom={true}
          zoomControl={false}
          attributionControl={false}
        >
          <ZoomListener onZoomChange={(z) => { currentZoomRef.current = z; setCurrentZoom(z); }} />
          {/* 中心点控制器：选中城市后平滑飞入 */}
          <MapController center={centerPoint} />

          {/* 独立的标记图层：zIndex 高于省份 overlay pane，
              保证省份图层在缩放时重挂也不会盖住地点标记、吞掉点击 */}
          <Pane name="markerTop" style={{ zIndex: 600 }} />

          {/* 高德地图底图（attributionControl 已关闭，不显示归属文字） */}
          <TileLayer
            url={mapStyle === 'normal' ? GAODE_LAYERS.normal : GAODE_LAYERS.satellite}
            subdomains={['1', '2', '3', '4']}
            maxZoom={18}
          />
          
          {/* 卫星图模式时叠加道路标注层 */}
          {mapStyle === 'satellite' && (
            <TileLayer
              url={GAODE_LAYERS.road}
              subdomains={['1', '2', '3', '4']}
              maxZoom={18}
            />
          )}
          
          {/* 右下角比例尺：随缩放自动换算（只显示公制 km） */}
          <ScaleControl position="bottomright" metric imperial={false} maxWidth={120} />

          {/* 省份边界图层：只挂载一次，缩放时由上面的 useEffect 就地 setStyle 刷新 */}
          <GeoJSON
            ref={geoJsonRef}
            data={geoData}
            style={(feature) => geoJsonStyle(feature, currentZoom)}
            onEachFeature={onEachFeature}
          />
          
          {/* 地点标记 */}
          {locations.map((location) => (
            <CircleMarker
              key={location.序号}
              pane="markerTop"
              center={[location.纬度, location.经度]}
              radius={getMarkerRadius(currentZoom)}
              pathOptions={{
                fillColor: getPointColor(location),
                fillOpacity: 0.8,
                color: '#fff',
                weight: 1,
              }}
              eventHandlers={{
                click: () => {
                  setSelectedLocation(location);
                },
              }}
            >
              {/* tooltip 始终按需 hover 显示，避免缩放跨过 6 级时一次性挂载 241 个 tooltip 造成卡顿 */}
              <Tooltip direction="top" offset={[0, -5]} permanent={false}>
                {location.地点小区}
              </Tooltip>
            </CircleMarker>
          ))}

          {/* 中心点红星标记 */}
          {centerPoint && (
            <Marker
              position={[centerPoint.lat, centerPoint.lng]}
              icon={starIcon}
              pane="markerTop"
            >
              <Tooltip direction="top" offset={[0, -16]}>{centerPoint.name}（中心点）</Tooltip>
            </Marker>
          )}
        </MapContainer>
      )}

      {/* 移动端：收起时的展开按钮（仅手机显示），点开右上角控制面板 */}
      {!panelOpen && (
        <button
          onClick={() => setPanelOpen(true)}
          aria-label="展开控制面板"
          className="absolute right-4 top-4 z-[1001] flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-gray-700 shadow-md md:hidden"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      )}

      {/* 右侧控制面板（右上角）：桌面常显，手机收起时用按钮展开 */}
      <div className={`absolute right-4 top-4 z-[1000] flex max-h-[80vh] flex-col gap-2 overflow-y-auto ${panelOpen ? 'flex' : 'hidden'} md:max-h-none md:overflow-visible md:flex`}>
        {/* 移动端关闭按钮 */}
        <button
          onClick={() => setPanelOpen(false)}
          aria-label="收起控制面板"
          className="self-end rounded-full bg-white/95 p-1 text-gray-600 shadow-md md:hidden"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* 中心点城市选择：省 + 市 两级，覆盖全国任意城市 */}
        <div className="rounded-lg bg-white/95 p-3 shadow-md w-48">
          <h4 className="mb-2 text-xs font-medium text-gray-700">中心点城市</h4>
          <select
            value={centerProv}
            onChange={(e) => {
              setCenterProv(e.target.value);
              setCenterCity('');
              setCenterPoint(null);
            }}
            className="mb-2 w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-700 focus:border-blue-400 focus:outline-none"
          >
            <option value="">— 省 / 直辖市 —</option>
            {CHINA_PROVINCES.map((p) => (
              <option key={p.name} value={p.name}>{p.name}</option>
            ))}
          </select>
          <select
            value={centerCity}
            disabled={!centerProv}
            onChange={(e) => {
              const cityName = e.target.value;
              const prov = CHINA_PROVINCES.find((p) => p.name === centerProv);
              const city = prov?.cities.find((c) => c.name === cityName);
              setCenterCity(cityName);
              if (prov && city) {
                setCenterPoint({
                  name: `${prov.name} · ${city.name}`,
                  lat: city.lat,
                  lng: city.lng,
                  key: city.name,
                });
              }
            }}
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-700 focus:border-blue-400 focus:outline-none disabled:opacity-50"
          >
            <option value="">— 市 —</option>
            {CHINA_PROVINCES.find((p) => p.name === centerProv)?.cities.map((c) => (
              <option key={c.name} value={c.name}>{c.name}</option>
            ))}
          </select>
          {centerPoint && (
            <button
              onClick={() => { setCenterProv(''); setCenterCity(''); setCenterPoint(null); }}
              className="mt-2 w-full rounded-md bg-gray-100 px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-200"
            >
              清除中心点
            </button>
          )}
        </div>

        {/* 地图样式切换 */}
        <div className="rounded-lg bg-white/95 p-3 shadow-md">
          <h4 className="mb-2 text-xs font-medium text-gray-700">地图样式</h4>
          <div className="flex gap-2">
            <button
              onClick={() => setMapStyle('normal')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                mapStyle === 'normal'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              标准
            </button>
            <button
              onClick={() => setMapStyle('satellite')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                mapStyle === 'satellite'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              卫星
            </button>
          </div>
        </div>

        {/* 颜色模式切换 */}
        <div className="rounded-lg bg-white/95 p-3 shadow-md">
          <h4 className="mb-2 text-xs font-medium text-gray-700">颜色模式</h4>
          <div className="flex gap-2">
            <button
              onClick={() => setColorMode('type')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                colorMode === 'type'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              按性质
            </button>
            <button
              onClick={() => setColorMode('livability')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                colorMode === 'livability'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              按宜居度
            </button>
          </div>
        </div>
      </div>

      {/* 详情面板（左上角） */}
      {selectedLocation && (
        <div className="absolute left-4 top-4 z-[1000] w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-120px)] overflow-y-auto rounded-lg bg-white/95 p-4 shadow-lg backdrop-blur-sm">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="text-lg font-bold text-gray-800">
                {selectedLocation.地点小区}
              </h3>
              <p className="text-sm text-gray-600">
                {selectedLocation.省份} · {selectedLocation.所在城市}
              </p>
            </div>
            <button
              onClick={() => setSelectedLocation(null)}
              className="rounded-full p-1 hover:bg-gray-100"
              aria-label="关闭"
            >
              <svg className="h-5 w-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <div className="space-y-3 text-sm">
            {/* 基本信息 */}
            <div className="rounded-md bg-gray-50 p-2">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-gray-500">行政区：</span>
                  <span className="text-gray-800">{selectedLocation.市县区镇 || '-'}</span>
                </div>
                <div>
                  <span className="text-gray-500">位置：</span>
                  <span className="text-gray-800">{selectedLocation.精准位置 || '-'}</span>
                </div>
              </div>
            </div>

            {/* 价格信息 */}
            {(() => {
              const { display: minPriceDisplay, aiCheck: minPriceAiCheck } = parsePrice(selectedLocation.最低房价);
              const { display: minRentDisplay, aiCheck: minRentAiCheck } = parsePrice(selectedLocation.最低租金);
              return (
                <div className="rounded-md bg-blue-50 p-2">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-gray-500">最低房价：</span>
                      <span className="font-medium text-blue-700">{minPriceDisplay || '-'}</span>
                    </div>
                    <div>
                      <span className="text-gray-500">最低租金：</span>
                      <span className="font-medium text-blue-700">{minRentDisplay || '-'}</span>
                    </div>
                  </div>
                  {(minPriceAiCheck || minRentAiCheck) && (
                    <div className="mt-2 grid grid-cols-2 gap-2 border-t border-blue-200 pt-2 text-xs">
                      <div>
                        <span className="text-gray-500">AI核查房价：</span>
                        <span className="font-medium text-blue-700">{minPriceAiCheck || '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">AI核查租金：</span>
                        <span className="font-medium text-blue-700">{minRentAiCheck || '-'}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 属性标签 */}
            <div className="flex flex-wrap gap-1">
              <span className="inline-flex items-center rounded-full bg-purple-100 px-2 py-0.5 text-xs text-purple-700">
                {selectedLocation.性质}
              </span>
              <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">
                {selectedLocation.景观}
              </span>
              {selectedLocation.三甲医院 === '有' && (
                <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">
                  有三甲医院
                </span>
              )}
              {selectedLocation.宜居程度 && (
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${
                  selectedLocation.宜居程度 === '高' ? 'bg-green-100 text-green-700' :
                  selectedLocation.宜居程度 === '中' ? 'bg-yellow-100 text-yellow-700' :
                  'bg-red-100 text-red-700'
                }`}>
                  宜居度：{selectedLocation.宜居程度}
                </span>
              )}
            </div>

            {/* 交通情况 */}
            {selectedLocation.交通情况 && (
              <div>
                <span className="text-gray-500 text-xs">交通：</span>
                <p className="text-gray-700">{selectedLocation.交通情况}</p>
              </div>
            )}

            {/* 气候信息 */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-md bg-orange-50 p-2">
                <div className="text-gray-500">夏季</div>
                <div className="text-gray-800">{selectedLocation.夏季温度湿度}</div>
              </div>
              <div className="rounded-md bg-blue-50 p-2">
                <div className="text-gray-500">冬季</div>
                <div className="text-gray-800">{selectedLocation.冬季温度湿度}</div>
              </div>
            </div>

            {/* 一句话感受 */}
            {selectedLocation.一句话感受 && (
              <div>
                <span className="text-gray-500 text-xs">感受：</span>
                <p className="text-gray-700 italic">"{selectedLocation.一句话感受}"</p>
              </div>
            )}

            {/* 缺点 */}
            {selectedLocation.缺点 && (
              <div className="rounded-md bg-red-50 p-2">
                <span className="text-gray-500 text-xs">缺点：</span>
                <p className="text-red-700 text-xs">{selectedLocation.缺点}</p>
              </div>
            )}

            {/* 适合人群 */}
            {selectedLocation.适合人群 && (
              <div>
                <span className="text-gray-500 text-xs">适合：</span>
                <p className="text-gray-700">{selectedLocation.适合人群}</p>
              </div>
            )}

            {/* 坐标信息 */}
            <div className="text-xs text-gray-400 pt-2 border-t">
              经度：{selectedLocation.经度.toFixed(6)}° · 纬度：{selectedLocation.纬度.toFixed(6)}°
            </div>
          </div>
        </div>
      )}

      {/* 右下角：缩放级别徽标（位于比例尺上方，避免重叠） */}
      <div className="absolute bottom-12 right-4 z-[1000] flex justify-end">
        <div className="rounded-lg bg-white/95 px-3 py-1.5 text-xs font-medium text-gray-700 shadow-md">
          缩放级别：Z{currentZoom}
        </div>
      </div>

      {/* 移动端：图例收起时的展开按钮（仅手机显示） */}
      {!legendOpen && (
        <button
          onClick={() => setLegendOpen(true)}
          aria-label="展开图例"
          className="absolute bottom-4 left-4 z-[1001] rounded-full bg-white/95 px-3 py-2 text-xs font-medium text-gray-700 shadow-md md:hidden"
        >
          图例
        </button>
      )}

      {/* 图例：桌面常显，手机收起时用按钮展开 */}
      <div className={`absolute bottom-4 left-4 z-[1000] rounded-lg bg-white/90 p-3 shadow-md ${legendOpen ? 'block' : 'hidden'} md:block`}>
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-xs font-medium text-gray-700">图例{colorMode === 'type' ? '（按性质）' : '（按宜居度）'}</h4>
          <button
            onClick={() => setLegendOpen(false)}
            aria-label="收起图例"
            className="rounded-full p-0.5 text-gray-500 md:hidden"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        {colorMode === 'type' ? (
          <div className="space-y-1 text-xs text-gray-600">
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: '#FF6B6B' }} />
              <span>空城</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: '#4ECDC4' }} />
              <span>旅游度假区</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: '#45B7D1' }} />
              <span>康养小城</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: '#96CEB4' }} />
              <span>老城</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: '#FFEAA7' }} />
              <span>特别</span>
            </div>
          </div>
        ) : (
          <div className="space-y-1 text-xs text-gray-600">
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: '#10B981' }} />
              <span>宜居度高</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: '#F59E0B' }} />
              <span>宜居度中</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: '#EF4444' }} />
              <span>宜居度低</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full" style={{ backgroundColor: '#6B7280' }} />
              <span>未评</span>
            </div>
          </div>
        )}
        <div className="mt-2 pt-2 border-t text-gray-500">
          缩放级别：{currentZoom} · 共 {locations.length} 个地点
        </div>
      </div>
    </div>
  );
}