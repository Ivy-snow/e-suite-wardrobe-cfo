import {trialAI} from './ai.mjs';
import {tryOn} from './try-on.mjs';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const weatherCache = new Map();
const weatherPending = new Map();
const geocodeCache = new Map();
const WEATHER_CACHE_MS = 30 * 60 * 1000;
const WEATHER_STALE_MS = 6 * 60 * 60 * 1000;
const CITY_LOOKUP_ALIASES = { '厦门': 'Xiamen', '香港': 'Hong Kong', '台北': 'Taipei', '澳门': 'Macau' };

const WMO_TEXT = {
  0: '晴', 1: '晴间多云', 2: '多云', 3: '阴', 45: '雾', 48: '雾凇', 51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨',
  56: '冻毛毛雨', 57: '冻毛毛雨', 61: '小雨', 63: '中雨', 65: '大雨', 66: '冻雨', 67: '冻雨', 71: '小雪', 73: '中雪',
  75: '大雪', 77: '冰粒', 80: '阵雨', 81: '阵雨', 82: '强阵雨', 85: '阵雪', 86: '强阵雪', 95: '雷暴', 96: '雷暴伴冰雹', 99: '强雷暴伴冰雹'
};

function sendJson(response, status, data) { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); response.end(JSON.stringify(data)); }
function compactCity(value) {
  const city = String(value || '').trim().replace(/[\r\n<>]/g, '');
  if (!city || city.length > 60) throw Error('请输入 1 到 60 个字符的城市名称');
  return city;
}
async function fetchJson(url, errorMessage) {
  let lastError;
  // 免费天气服务偶尔会有跨境网络抖动或短时限流；仅对可恢复错误做短退避重试。
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
      const body = await response.json().catch(() => null);
      if (response.ok && !body?.error) return body;
      const message = body?.reason || body?.error || errorMessage;
      const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
      if (!retryable) throw Error(message);
      lastError = Error(message);
    } catch (error) {
      lastError = error;
    }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
  }
  const error = Error(lastError?.message || errorMessage); error.status = 502; throw error;
}
async function lookupWeather(cityInput) {
  const key = compactCity(cityInput).toLocaleLowerCase('zh-CN');
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.cachedAt < WEATHER_CACHE_MS) return { ...cached.value, cached: true };
  if (!weatherPending.has(key)) {
    const pending = refreshWeather(cityInput).finally(() => weatherPending.delete(key));
    weatherPending.set(key, pending);
  }
  if (cached && Date.now() - cached.cachedAt < WEATHER_STALE_MS) {
    weatherPending.get(key).catch(() => {});
    return { ...cached.value, cached: true, stale: true, source: 'Open-Meteo（临时缓存）' };
  }
  return weatherPending.get(key);
}
async function refreshWeather(cityInput) {
  const city = compactCity(cityInput);
  const cacheKey = city.toLocaleLowerCase('zh-CN');
  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < WEATHER_CACHE_MS) return { ...cached.value, cached: true };
  try {
    const geocodeUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
    geocodeUrl.search = new URLSearchParams({ name: CITY_LOOKUP_ALIASES[city] || city, count: '1', language: 'zh', format: 'json' });
    const geocode = geocodeCache.get(cacheKey) || await fetchJson(geocodeUrl, '城市搜索失败');
    const place = geocode.results?.[0];
    if (!place || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) throw Error(`未找到“${city}”，请尝试“城市, 国家/地区”`);
    geocodeCache.set(cacheKey, geocode);
    const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
    forecastUrl.search = new URLSearchParams({
      latitude: String(place.latitude), longitude: String(place.longitude), timezone: 'auto', forecast_days: '2',
      current: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m',
      hourly: 'temperature_2m,apparent_temperature,precipitation_probability,weather_code',
      daily: 'temperature_2m_min,temperature_2m_max,precipitation_probability_max,uv_index_max'
    });
    const forecast = await fetchJson(forecastUrl, '天气服务暂时不可用');
    const current = forecast.current || {};
  // current.time 可能带分钟，而 hourly.time 固定整点；取不早于当前时刻的第一小时。
    const hourlyIndex = forecast.hourly?.time?.findIndex(time => String(time) >= String(current.time));
    const probability = hourlyIndex >= 0 ? forecast.hourly.precipitation_probability?.[hourlyIndex] : forecast.daily?.precipitation_probability_max?.[0];
    const firstHour = hourlyIndex >= 0 ? hourlyIndex : Math.max(0, forecast.hourly?.time?.length - 24);
    const hourly = (forecast.hourly?.time || []).slice(firstHour, firstHour + 30).map((time, index) => ({
    time, temperature: forecast.hourly.temperature_2m?.[firstHour + index] ?? null,
    apparentTemperature: forecast.hourly.apparent_temperature?.[firstHour + index] ?? null,
    rainProbability: forecast.hourly.precipitation_probability?.[firstHour + index] ?? null,
    weatherCode: forecast.hourly.weather_code?.[firstHour + index] ?? null,
    condition: WMO_TEXT[forecast.hourly.weather_code?.[firstHour + index]] || '天气变化'
    }));
    const result = {
    city: place.name, admin1: place.admin1 || '', country: place.country || '', latitude: place.latitude, longitude: place.longitude,
    temperature: current.temperature_2m, apparentTemperature: current.apparent_temperature, humidity: current.relative_humidity_2m,
    precipitation: current.precipitation, rainProbability: probability ?? forecast.daily?.precipitation_probability_max?.[0] ?? null,
    windSpeed: current.wind_speed_10m, uvIndex: forecast.daily?.uv_index_max?.[0] ?? null,
    temperatureMin: forecast.daily?.temperature_2m_min?.[0] ?? null, temperatureMax: forecast.daily?.temperature_2m_max?.[0] ?? null,
    condition: WMO_TEXT[current.weather_code] || '天气变化', weatherCode: current.weather_code, observedAt: current.time || null, timezone: forecast.timezone || 'auto', hourly,
    source: 'Open-Meteo（开发期）', cached: false
    };
    weatherCache.set(cacheKey, { cachedAt: Date.now(), value: result });
    return result;
  } catch (error) {
    if (cached && Date.now() - cached.cachedAt < WEATHER_STALE_MS) return { ...cached.value, cached: true, stale: true, source: 'Open-Meteo（临时缓存）' };
    throw error;
  }
}


const routes=new Map();
for(const f of ["app.js","journal.js","studio.js","closet-tools.js","insights.js","index.html","style.css","journal.css","guest.js","diary-sync.js"])routes.set('/'+f,'frontend/'+f);
routes.set('/','frontend/index.html');
for(const dir of ['assets/demo','data/demo','packages/domain']){
 for(const name of await (await import('node:fs/promises')).readdir(path.join(root,dir))){
   if(/^[a-z0-9-]+\.(png|json|js)$/.test(name))routes.set('/'+dir+'/'+name,dir+'/'+name);
 }
}
http.createServer(async(req,res)=>{
 try{
  if(process.env.TRIAL_PASSWORD || process.env.REQUIRE_LOGIN){
    if(!process.env.TRIAL_PASSWORD || req.headers.authorization!=='Basic '+Buffer.from('reviewer:'+process.env.TRIAL_PASSWORD).toString('base64')){
      res.writeHead(401,{'WWW-Authenticate':'Basic realm="E-Suite Studio Trial"'});return res.end('Trial login required');
    }
  }
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/ai/'))return trialAI(req,res,url.pathname.slice(8));
  if(url.pathname==='/api/try-on'||url.pathname.startsWith('/try-on/'))return tryOn(req,res,url.pathname);
  if(!['GET','HEAD'].includes(req.method))return sendJson(res,405,{error:'演示账号仅支持本机操作'});
  if(url.pathname==='/api/weather')return sendJson(res,200,await lookupWeather(url.searchParams.get('city')));
  const file=routes.get(url.pathname);
  if(!file)return sendJson(res,404,{error:'演示版未开放此功能'});
  const data=await readFile(path.join(root,file));
  res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':file.endsWith('.png')?'public,max-age=3600':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(req.method==='HEAD'?undefined:data);
 }catch{sendJson(res,503,{error:'天气暂不可用，可手动调温'})}
}).listen(Number(process.env.PORT||4197),process.env.HOST||'127.0.0.1',()=>console.log('衣序演示已启动'));
