import {store as localStorage} from './guest.js';
const displayImageUrl = value => { const url = assetUrl(value); return url.startsWith('/api/cloud/media/') ? url + '?direct=1' : url; };
import { evaluateFit, fitLabel } from '../packages/domain/fit.js';
import { parseWardrobeImport } from '../packages/domain/import.js';
import { deriveAvatarProfile } from '../packages/domain/avatar-profile.js';


const $ = selector => document.querySelector(selector);
document.documentElement.classList.toggle('cloud-deployment', !['127.0.0.1', 'localhost'].includes(location.hostname));
const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const assetUrl = value => String(value || '').startsWith('data:') ? value : String(value || '').startsWith('/') ? value : `/${value}`;
// 公网 IP 的 HTTP 演示环境不是安全上下文，部分浏览器不会暴露 crypto.randomUUID。
// 这里保留 UUID 优先策略，并为本地数据提供不依赖 HTTPS 的唯一 ID 回退。
const createClientId = () => globalThis.crypto?.randomUUID?.() || `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
const labels = { top: '上衣', bottom: '下装', outerwear: '外套', dress: '连衣裙', shoes: '鞋履', bag: '包袋' };
const demoWeather = {
  'demo-top-white': { min_temp: 20, max_temp: 33, breathable: true, rain_ready: false },
  'demo-top-shirt': { min_temp: 16, max_temp: 27, breathable: true, rain_ready: false },
  'demo-top-knit': { min_temp: 8, max_temp: 20, rain_ready: false },
  'demo-bottom-black': { min_temp: 10, max_temp: 25, rain_ready: true },
  'demo-bottom-denim': { min_temp: 12, max_temp: 25, rain_ready: false },
  'demo-bottom-gray': { min_temp: 13, max_temp: 26, rain_ready: false },
  'demo-outer': { min_temp: 8, max_temp: 20, rain_ready: true, windproof: true, sun_protection: true },
  'demo-shoes-white': { min_temp: 15, max_temp: 32, rain_ready: false },
  'demo-shoes-black': { min_temp: 12, max_temp: 25, rain_ready: false },
  'demo-outer-puffer': { min_temp: -5, max_temp: 12, rain_ready: true, windproof: true }
};
// 防雨短靴不是被冬季高跟短靴替代：它在湿冷、下雨时应当是优先鞋履。
const seasonalDemoOverrides = {
  'demo-shoes-boots-burgundy': {
    warmth: 3,
    occasions: ['casual', 'office', 'weekend'],
    weather: { min_temp: -5, max_temp: 15, rain_ready: true, windproof: true, breathable: false, sun_protection: false },
    ai_tags: { seasons: ['深秋', '冬季', '早春'], warmth: 3, weather: { min_temp: -5, max_temp: 15, rain_ready: true, windproof: true, breathable: false, sun_protection: false } }
  }
};
const db = await new Promise((resolve, reject) => {
  const request = indexedDB.open('yixu-public-trial-v1', 2);
  request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('state')) request.result.createObjectStore('state'); };
  request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
});
function read(key) { return new Promise((resolve, reject) => { const request = db.transaction('state').objectStore('state').get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); }
function save(key, value) { return new Promise((resolve, reject) => { const tx = db.transaction('state', 'readwrite'); tx.objectStore('state').put(value, key); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); }

const preset=await (await fetch('/data/demo/full-demo.json')).json();
let items=await read('items');
if(!items){items=preset.items;await save('items',items);}
const upgradedDemoItems = items.map(item => item.is_demo && demoWeather[item.id] && !item.weather ? { ...item, weather: demoWeather[item.id] } : item);
if (upgradedDemoItems.some((item, index) => item !== items[index])) { items = upgradedDemoItems; await save('items', items); }
const refreshedSeasonalItems = items.map(item => {
  const update = seasonalDemoOverrides[item.id];
  return update ? { ...item, ...update, ai_tags: { ...(item.ai_tags || {}), ...(update.ai_tags || {}) } } : item;
});
if (refreshedSeasonalItems.some((item, index) => item !== items[index])) { items = refreshedSeasonalItems; await save('items', items); }
const seasonalDemoIds = new Set(['demo-outer-windbreaker-coral', 'demo-dress-linen-yellow', 'demo-top-cardigan-chocolate', 'demo-outer-puffer-ivory', 'demo-bottom-skort-black', 'demo-shoes-boots-burgundy']);
try {
  const seasonalResponse = await fetch('/data/demo/full-demo.json');
  const seasonalSource = await seasonalResponse.json();
  const curatedResponse = await fetch('/data/demo/curated-additions.json');
  const curatedSource = curatedResponse.ok ? await curatedResponse.json() : { items: [] };
  const knownIds = new Set(items.map(item => item.id));
  const additions = [...seasonalSource.items.filter(item => seasonalDemoIds.has(item.id)), ...(curatedSource.items || [])].filter(item => !knownIds.has(item.id));
  if (additions.length) { items = [...items, ...additions]; await save('items', items); }
} catch { /* 网络不可用时保留已有本地衣橱，不阻塞页面。 */ }
if(!localStorage.getItem('initial-history-v1')){
  const existing=JSON.parse(localStorage.getItem('yixu-wear-v1')||'[]');
  const dates=new Set(existing.map(e=>e.date));
  localStorage.setItem('yixu-wear-v1',JSON.stringify([...existing,...preset.history.filter(e=>!dates.has(e.date))]));
  const defaults=new Map(preset.items.map(i=>[i.id,i]));
  items=items.map(i=>defaults.has(i.id)?{...i,price:i.price??defaults.get(i.id).price,purchase_date:i.purchase_date||defaults.get(i.id).purchase_date}:i);
  await save('items',items);
  localStorage.setItem('initial-history-v1','1');
}
let profile = await read('profile') || preset.profile;
let snapshots = await read('body_snapshots') || preset.body_snapshots;
let selectedSnapshotId = await read('selected_snapshot_id') || '';
function logStock(kind,id){
  try{
    const now=new Date(),month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
    const key='yixu-stock-events';
    const list=JSON.parse(localStorage.getItem(key)||'[]').filter(e=>e.month===month);
    if(!list.some(e=>e.id===id&&e.kind===kind))localStorage.setItem(key,JSON.stringify([...list,{kind,id,month}]));
  }catch{}
}
let editingItem = null, pendingAiTags = null, pendingFlatlayImage = null;
const persistLocalState = () => Promise.all([save('items', items), save('profile', profile), save('body_snapshots', snapshots), save('selected_snapshot_id', selectedSnapshotId)]);
const reset=document.createElement('button');
reset.innerText='重置演示';
document.querySelector('.header-actions').prepend(reset);
reset.onclick=async()=>{
 if(!confirm('只清空这个浏览器的演示衣柜和演示记录，继续吗？'))return;
 await new Promise((ok,fail)=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').clear();tx.oncomplete=ok;tx.onerror=fail;});
 localStorage.reset();location.reload();
};
function latestSnapshot() { return snapshots.slice().sort((a, b) => b.measured_at.localeCompare(a.measured_at))[0] || null; }
// 旧版导入曾按数组首项选择快照；迁移一次到“默认最新”，之后仍允许用户手动切换。
if (await read('snapshot-default-rule') !== 'latest-v1') {
  const latest = latestSnapshot();
  if (latest) { selectedSnapshotId = latest.id; await save('selected_snapshot_id', selectedSnapshotId); }
  await save('snapshot-default-rule', 'latest-v1');
}
function activeSnapshot() { return snapshots.find(snapshot => snapshot.id === selectedSnapshotId) || latestSnapshot(); }
function evaluation(item) { return evaluateFit(item, activeSnapshot()); }
function snapshotText(snapshot) { return snapshot ? `${snapshot.measured_at.slice(0, 10)}：胸 ${snapshot.chest || '—'} / 腰 ${snapshot.waist || '—'} / 臀 ${snapshot.hip || '—'} / 肩 ${snapshot.shoulder || '—'} cm` : '尚未保存体型快照'; }
function avatarProfile() { return deriveAvatarProfile(activeSnapshot() ?? {}, profile); }
function avatarFigure(avatar) {
  return `<figure class="avatar-figure ${avatar.heightBand.id} ${avatar.silhouette.id}"><img src="/assets/demo/look-001.png" alt="当前 AI 试穿模特"><figcaption>AI 试穿模特 · 比例预览</figcaption></figure>`;
}

function render() {

  $('#grid').replaceChildren();
  for (const item of items) {
    const card = document.createElement('button'); card.className = 'card';
    const result = evaluation(item); const media = document.createElement('div'); media.className = 'card-media';
    if (item.image_path) { const image = document.createElement('img'); image.src = displayImageUrl(item.image_path); image.alt = item.name; media.append(image); }
    else { const placeholder = document.createElement('div'); placeholder.className = 'placeholder'; placeholder.textContent = `${labels[item.category]} · 图片待制作`; media.append(placeholder); }
    if (result.level === 'tight') { const blocked = document.createElement('span'); blocked.className = 'fit-blocked-overlay'; blocked.innerHTML = '<b>不合适</b><small>当前体型快照</small>'; media.append(blocked); }
    card.append(media);
    const title = document.createElement('h3'); title.textContent = item.name;
    const meta = document.createElement('small'); meta.textContent = `${item.is_demo ? '演示单品' : '我的衣物'} · ${{ available: '可穿', washing: '清洗中', retired: '已停用' }[item.availability]}`;
    const badge = document.createElement('span'); badge.className = `fit-badge ${result.level}`; badge.textContent = `合身判定：${fitLabel(result.level)}`;
    const detail = document.createElement('small'); detail.className = 'fit-detail'; detail.textContent = result.reason;
    card.append(title, meta, badge, detail);
    if (item.weather && Object.keys(item.weather).length) { const weatherTag = document.createElement('small'); weatherTag.className = 'weather-tag'; const range = [item.weather.min_temp, item.weather.max_temp].every(Number.isFinite) ? `${item.weather.min_temp}~${item.weather.max_temp}°C` : '天气标签'; const extras = [item.weather.rain_ready === true ? '雨天' : '', item.weather.windproof ? '防风' : '', item.weather.breathable ? '透气' : ''].filter(Boolean); weatherTag.textContent = `☀ ${range}${extras.length ? ` · ${extras.join(' / ')}` : ''}`; card.append(weatherTag); }
    const ai = item.ai_tags || {}; const weather = { ...(ai.weather || {}), ...(item.weather || {}) };
    const occasionLabels = { casual: '日常', office: '通勤', weekend: '周末/约会' };
    const tagValues = [
      { value: labels[item.category] || item.category, tone: 'category' },
      ...(ai.colors || item.colors || []).map(value => ({ value, tone: 'color' })),
      ai.material ? { value: ai.material, tone: 'material' } : null,
      ai.silhouette ? { value: ai.silhouette, tone: 'shape' } : null,
      ...(ai.styles || item.styles || []).map(value => ({ value, tone: 'style' })),
      ...(ai.seasons || []).map(value => ({ value, tone: 'season' })),
      ...(ai.occasions || item.occasions || []).map(value => ({ value: occasionLabels[value] || value, tone: 'occasion' })),
      Number.isFinite(Number(ai.warmth ?? item.warmth)) ? { value: `保暖 ${ai.warmth ?? item.warmth}/5`, tone: 'warmth' } : null,
      Number.isFinite(Number(weather.min_temp)) && Number.isFinite(Number(weather.max_temp)) ? { value: `${weather.min_temp}~${weather.max_temp}°C`, tone: 'weather' } : null,
      weather.rain_ready === true ? { value: '雨天适配', tone: 'weather' } : null, weather.windproof ? { value: '防风', tone: 'weather' } : null, weather.breathable ? { value: '透气', tone: 'weather' } : null, weather.sun_protection ? { value: '防晒', tone: 'weather' } : null
    ].filter(Boolean).slice(0, 16);
    if (tagValues.length) {
      const list = document.createElement('div'); list.className = 'garment-tags'; const visibleCount = 6;
      tagValues.forEach((entry, index) => { const tag = document.createElement('span'); tag.textContent = entry.value; tag.className = `tag-${entry.tone}${index >= visibleCount ? ' tag-extra' : ''}`; list.append(tag); });
      if (tagValues.length > visibleCount) { const more = document.createElement('span'); more.className = 'tag-more'; more.setAttribute('role', 'button'); more.tabIndex = 0; more.textContent = `更多 +${tagValues.length - visibleCount}`; const toggle = event => { event.preventDefault(); event.stopPropagation(); const expanded = list.classList.toggle('expanded'); more.textContent = expanded ? '收起' : `更多 +${tagValues.length - visibleCount}`; }; more.onclick = toggle; more.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') toggle(event); }; list.append(more); }
      card.append(list);
    }
    card.onclick = () => edit(item);
    const tile = document.createElement('div');
    tile.className = 'closet-tile';
    const remix = document.createElement('button');
    remix.className = 'remix';
    remix.disabled = item.availability !== 'available' || result.level === 'tight';
    remix.textContent = remix.disabled ? '暂不可搭配' : '一衣多穿 ↗';
    remix.onclick = () => window.YiXu.remix(item.id);
    tile.append(card, remix);
    $('#grid').append(tile);
  }
  updateCloset();
  const snapshotSelect = $('#snapshot-select');
  snapshotSelect.replaceChildren(new Option('尚未保存体型快照', ''));
  for (const snapshot of snapshots.slice().sort((left, right) => right.measured_at.localeCompare(left.measured_at))) snapshotSelect.add(new Option(snapshotText(snapshot), snapshot.id, false, snapshot.id === activeSnapshot()?.id));
  snapshotSelect.onchange = async () => { selectedSnapshotId = snapshotSelect.value; await save('selected_snapshot_id', selectedSnapshotId); render(); };
  const history = snapshots.slice().sort((left, right) => right.measured_at.localeCompare(left.measured_at)).map(snapshot => `<li>${snapshotText(snapshot)}</li>`).join('');
  $('#snapshot-info').innerHTML = `<p><strong>当前体型基准</strong><br>${snapshotText(activeSnapshot())}</p>${history ? `<details><summary>查看 ${snapshots.length} 条快照历史</summary><ul>${history}</ul></details>` : ''}`;
  const avatar = avatarProfile();
  $('#avatar-profile').innerHTML = `${avatarFigure(avatar)}<div class="avatar-profile-icon">✦</div><div><p class="avatar-profile-kicker">我的试穿模特</p><h3>${escapeHtml(avatar.heightBand.label)} · ${escapeHtml(avatar.silhouette.label)}</h3><p>${escapeHtml(avatar.silhouette.description)} 当前版型偏好：${escapeHtml(avatar.fit)}。</p><small>${avatar.hasMeasurements ? '由当前体型快照生成；仅作为 AI 默认模特的比例参考。' : '填写身高或围度后，会生成更贴近你的默认模特预设。'}</small></div>`;
}

const aiTagButton = document.createElement('button'); aiTagButton.type = 'button'; aiTagButton.id = 'ai-tag'; aiTagButton.textContent = '✦ AI 识别衣物标签';
const aiTagStatus = document.createElement('p'); aiTagStatus.id = 'ai-tag-status'; aiTagStatus.setAttribute('role', 'status'); aiTagStatus.textContent = '识别结果会回填表单；保存前请确认类别、温度与功能标签。';
$('#item-form footer').before(aiTagButton, aiTagStatus);
const removeItemButton = document.createElement('button'); removeItemButton.type = 'button'; removeItemButton.id = 'remove-item'; removeItemButton.textContent = '移除衣物'; removeItemButton.hidden = true; $('#item-form footer').prepend(removeItemButton);
function imageAsDataUrl(source) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onerror = reject; reader.onload = () => resolve(reader.result); if (source instanceof Blob) reader.readAsDataURL(source); else fetch(source.startsWith('data:') ? source : `/${source}`).then(response => response.ok ? response.blob() : Promise.reject(Error('衣物图片读取失败'))).then(blob => reader.readAsDataURL(blob)).catch(reject); }); }
let editorVersion=0;
const flatlayTools = document.createElement('section'); flatlayTools.className = 'flatlay-tools'; flatlayTools.innerHTML = '<div class="flatlay-preview"><span>上传单件衣物照或上身照后，可生成统一平铺图</span></div><div><button type="button" id="generate-flatlay">✦ AI 平铺整理</button><p id="flatlay-status">可选：仅在需要从人物照片提取衣物时调用 Qwen-Image。</p></div>';
$('#item-form').elements.photo.closest('label').after(flatlayTools);
const privacy=document.createElement('small');
privacy.textContent='点击 AI 功能将把图片发送至云端处理。公开演示使用 HTTP，请勿上传人脸或隐私照片。';
flatlayTools.after(privacy);
const flatlayPreview = flatlayTools.querySelector('.flatlay-preview'); const flatlayStatus = flatlayTools.querySelector('#flatlay-status'); const flatlayButton = flatlayTools.querySelector('#generate-flatlay');
function previewFlatlay(source, caption) { flatlayPreview.innerHTML = `<img src="${source}" alt="衣物平铺预览"><span>${caption}</span>`; }
$('#item-form').elements.photo.onchange = async event => { const file = event.target.files[0]; editorVersion++; pendingAiTags=null; pendingFlatlayImage = null; if (!file) return; if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { flatlayStatus.textContent = '请选择 JPEG、PNG 或 WebP 图片。'; return; } previewFlatlay(await imageAsDataUrl(file), '原图预览 · 可继续 AI 平铺整理'); flatlayStatus.textContent = '原图已选择；可以直接保存，也可以点击 AI 平铺整理。'; };
flatlayButton.onclick = async () => {
  const file = $('#item-form').elements.photo.files[0]; if (!file) { flatlayStatus.textContent = '请先上传一张人物上身照或单件衣物照片。'; return; }
  const version=editorVersion;
  if(file.size>5*1024*1024){flatlayStatus.textContent='请选择 5 MB 以内的图片。';return;}
  flatlayButton.disabled = true; flatlayButton.textContent = '正在生成平铺图…'; flatlayStatus.textContent = '正在移除人物与背景、整理单件衣物；通常需要几十秒…';
  try { const response = await fetch('/api/ai/garment-flatlay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: await imageAsDataUrl(file) }) }); const result = await response.json(); if(version!==editorVersion)return; if (!response.ok || result.mode === 'not-configured') throw Error(result.error || 'AI 平铺整理失败'); pendingFlatlayImage = result.imageUrl; previewFlatlay(result.imageUrl, result.mode === 'cache' ? '已读取平铺图缓存' : 'AI 平铺图 · 保存后进入衣柜'); flatlayStatus.textContent = '平铺图已生成。可继续用 AI 识别标签，确认后保存。'; }
  catch (error) { if(version!==editorVersion)return; flatlayStatus.textContent = `生成失败：${error.message || '请稍后重试'}`; }
  finally { flatlayButton.disabled = false; flatlayButton.textContent = '✦ AI 平铺整理'; }
};
aiTagButton.onclick = async () => {
  const form = $('#item-form'); const file = form.elements.photo.files[0]; const source = pendingFlatlayImage || file || editingItem?.image_path;
  if (!source) { aiTagStatus.textContent = '请先选择一张衣物图片，再进行 AI 识别。'; return; }
  const version=editorVersion;
  aiTagButton.disabled = true; aiTagButton.textContent = 'AI 正在识别…'; aiTagStatus.textContent = '正在识别类别、颜色、风格和天气属性…';
  try {
    const response = await fetch('/api/ai/garment-tags', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: await imageAsDataUrl(source) }) });
    const result = await response.json(); if(version!==editorVersion)return; if (!response.ok || result.mode === 'not-configured') throw Error(result.error || 'AI 识别失败');
    const tags = result.tags; pendingAiTags = tags; if (!form.elements.name.value.trim() && tags.name) form.elements.name.value = tags.name;
    form.elements.category.value = tags.category || form.elements.category.value; form.elements.category.onchange?.();
    if (Number.isFinite(Number(tags.weather?.min_temp))) form.elements.min_temp.value = String(tags.weather.min_temp);
    if (Number.isFinite(Number(tags.weather?.max_temp))) form.elements.max_temp.value = String(tags.weather.max_temp);
    if (typeof tags.weather?.rain_ready === 'boolean') form.elements.rain_ready.value = String(tags.weather.rain_ready);
    for (const key of ['windproof', 'breathable', 'sun_protection']) form.elements[key].checked = Boolean(tags.weather?.[key]);
    aiTagStatus.textContent = `已识别：${tags.colors?.join(' / ') || '颜色待确认'} · ${tags.material || '材质待确认'} · ${(tags.styles || []).join(' / ') || '风格待确认'}。`;
  } catch (error) { if(version!==editorVersion)return; aiTagStatus.textContent = error.message || 'AI 识别失败'; }
  finally { aiTagButton.disabled = false; aiTagButton.textContent = '✦ AI 识别衣物标签'; }
};
function edit(item = {}) {
  editorVersion++; editingItem = item.id ? item : null; pendingAiTags = item.ai_tags || null; pendingFlatlayImage = null;
  const form = $('#item-form'); form.reset(); form.elements.price.value = item.price ?? '';
  const clock=new Date();
  form.elements.purchase_date.max=new Date(clock.getTime()-clock.getTimezoneOffset()*60000).toISOString().slice(0,10);
  form.elements.purchase_date.value=item.purchase_date||'';
  for(const field of form.querySelectorAll('[name=wear_season]')) field.checked = item.wear_seasons?.includes(field.value) || false;
  removeItemButton.hidden = !item.id;
  for (const key of ['id', 'name', 'category', 'availability']) if (item[key]) form.elements[key].value = item[key];
  let periods=form.querySelector('#item-periods');
  if(!periods){
    periods=document.createElement('fieldset');
    periods.id='item-periods';
    periods.innerHTML='<legend>使用年限</legend><div class="measurements"></div><small>折旧用于日均成本，预计报废用于使用进度，到期不会自动停用。</small>';
    form.elements.availability.closest('label').after(periods);
  }
  const fields=periods.querySelector('div');
  fields.replaceChildren();
  for(const [key,label] of [['depreciation_years','折旧年限'],['retirement_years','预计报废年限']]){
    const group=document.createElement('label');
    group.innerHTML=label+'<select><option>按品类默认</option><option>手动设置（年）</option></select><input type="number" min="0.5" max="50" step="0.5" required><small></small>';
    const [mode,input,info]=group.children;
    input.name=key;
    mode.selectedIndex=item[key]?1:0;
    input.value=item[key]||'';
    const update=()=>{
      const base=window.YiXu.lifeYears({name:form.elements.name.value,category:form.elements.category.value});
      mode.options[0].textContent='默认 · '+base+' 年';
      input.hidden=input.disabled=!mode.selectedIndex;
      input.style.display=input.hidden?'none':'';
      if(!input.value&&input.disabled)input.value=base;
      const date=Date.parse(form.elements.purchase_date.value),years=input.disabled?base:Number(input.value);
      info.textContent=Number.isFinite(date)&&years>0&&years<=50?'预计到期 '+new Date(date+365*years*86400000).toISOString().slice(0,10):'从买入日期起算';
    };
    mode.onchange=input.oninput=update;
    fields.append(group);
    group.refreshPeriod=update;
    update();
  }
  form.elements.name.oninput=form.elements.category.onchange=form.elements.purchase_date.oninput=()=>{for(const group of fields.children)group.refreshPeriod();};
  for (const part of ['chest', 'shoulder', 'waist', 'hip']) form.elements[part].value = item.measurements?.[part] ?? '';
  for (const part of ['min_temp', 'max_temp']) form.elements[part].value = item.weather?.[part] ?? '';
  form.elements.rain_ready.value = item.weather?.rain_ready == null ? '' : String(item.weather.rain_ready);
  for (const part of ['windproof', 'breathable', 'sun_protection']) form.elements[part].checked = Boolean(item.weather?.[part]);
  if (item.image_path) previewFlatlay(item.image_path.startsWith('data:') ? item.image_path : `/${item.image_path}`, '当前衣物图 · 可替换或重新整理'); else flatlayPreview.innerHTML = '<span>上传单件衣物照或上身照后，可生成统一平铺图</span>';
  flatlayStatus.textContent = item.image_path ? '可保留当前衣物图，或上传新图后使用 AI 平铺整理。' : '可选：仅在需要从人物照片提取衣物时调用 Qwen-Image。';
  aiTagStatus.textContent = item.image_path ? '可直接用已有图片识别；保存前请确认标签。' : '请先选择一张衣物图片，再进行 AI 识别。'; $('#item-error').textContent = ''; $('#editor').showModal();
}
removeItemButton.onclick = async () => {
  if (!editingItem) return;
  if (!confirm(`确定从衣柜移除“${editingItem.name}”吗？此操作只影响当前浏览器的本地衣柜。`)) return;
  const removedName = editingItem.name; items = items.filter(item => item.id !== editingItem.id); await save('items', items); logStock('out',editingItem.id); $('#editor').close(); editingItem = null; render(); $('#message').textContent = `已移除“${removedName}”。`;
};

function fillProfileForm() { for (const [key, field] of Object.entries(profile.fields)) if ($('#profile-form').elements[key]) $('#profile-form').elements[key].value = field.value; }
// 个人资料输入和模特预览并列展示；窄屏由 CSS 自动改为纵向。
const profileWorkspace = document.createElement('div'); profileWorkspace.className = 'profile-workspace';
const profileMain = document.createElement('div'); profileMain.className = 'profile-main';
const profileForm = $('#profile-form'), snapshotInfo = $('#snapshot-info'), avatarPanel = $('#avatar-profile');
profileForm.before(profileWorkspace); profileMain.append(profileForm, snapshotInfo); profileWorkspace.append(profileMain, avatarPanel);
fillProfileForm();
$('#add').onclick = () => edit(); $('#cancel').onclick = () => $('#editor').close(); $('#filter').onchange = render;
document.querySelectorAll('[data-tab]').forEach(button => button.onclick = () => { document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('active', x === button)); for (const id of ['closet', 'profile']) $(`#${id}`).hidden = id !== button.dataset.tab; });

$('#profile-form').onsubmit = async event => {
  event.preventDefault();
  try {
    const values = Object.fromEntries(new FormData(event.target));
    profile = { fields: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value, source: 'user', confirmed: true, updated_at: new Date().toISOString() }])) };
    const dimensions = Object.fromEntries(['chest', 'waist', 'hip', 'shoulder'].map(key => [key, values[key] === '' ? null : Number(values[key])]));
    if (Object.values(dimensions).some(value => value !== null)) { const snapshot = { id: createClientId(), measured_at: new Date().toISOString(), height: values.height === '' ? null : Number(values.height), ...dimensions }; snapshots = [...snapshots, snapshot]; selectedSnapshotId = snapshot.id; await save('body_snapshots', snapshots); await save('selected_snapshot_id', selectedSnapshotId); }
    await save('profile', profile); render(); $('#message').textContent = '个人档案已保存；衣物卡片已按最新快照重新计算。';
  } catch { $('#message').textContent = '保存失败，请检查浏览器存储空间。'; }
};

$('#item-form').onsubmit = async event => {
  event.preventDefault();
  try {
    if(flatlayButton.disabled||aiTagButton.disabled)throw Error('请等待 AI 处理完成再保存。');
    const form = event.target, old = items.find(x => x.id === form.elements.id.value);
    const item = { ...old, id: old?.id || createClientId(), is_demo: old?.is_demo ?? false };
    for (const key of ['name', 'category', 'availability']) item[key] = form.elements[key].value.trim();
    item.wear_seasons = [...form.querySelectorAll('[name=wear_season]:checked')].map(field=>field.value);
    item.price = form.elements.price.value === '' ? null : Number(form.elements.price.value);
    item.purchase_date=form.elements.purchase_date.value||null;
    for(const key of ['depreciation_years','retirement_years']){
      const input=form.elements[key];
      if(input.disabled)delete item[key];
      else item[key]=Number(input.value);
    }
    if (!item.name) throw Error('请填写名称');
    item.measurements = Object.fromEntries(['chest', 'shoulder', 'waist', 'hip'].map(key => [key, form.elements[key].value === '' ? null : Number(form.elements[key].value)]));
    const weather = { min_temp: form.elements.min_temp.value === '' ? undefined : Number(form.elements.min_temp.value), max_temp: form.elements.max_temp.value === '' ? undefined : Number(form.elements.max_temp.value), windproof: form.elements.windproof.checked, breathable: form.elements.breathable.checked, sun_protection: form.elements.sun_protection.checked };
    if (form.elements.rain_ready.value !== '') weather.rain_ready = form.elements.rain_ready.value === 'true';
    if (weather.min_temp != null && weather.max_temp != null && weather.min_temp > weather.max_temp) throw Error('适穿最低温不能高于最高温');
    item.weather = Object.fromEntries(Object.entries(weather).filter(([key, value]) => value !== undefined && (value !== false || key === 'rain_ready')));
    if (pendingAiTags) { item.ai_tags = pendingAiTags; item.colors = pendingAiTags.colors || item.colors || []; item.styles = pendingAiTags.styles || item.styles || []; item.occasions = pendingAiTags.occasions || item.occasions || []; item.warmth = Number.isFinite(Number(pendingAiTags.warmth)) ? Number(pendingAiTags.warmth) : item.warmth; }
    const file = form.elements.photo.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw Error('请选择 5 MB 以内的 JPEG、PNG 或 WebP 图片');
      const bitmap = await createImageBitmap(file); bitmap.close(); item.image_path = pendingFlatlayImage || await imageAsDataUrl(file); item.image_status = 'ready'; item.source = { type: pendingFlatlayImage ? 'ai_flatlay' : 'user_upload' }; item.is_demo = false;
    }
    items = old ? items.map(x => x.id === old.id ? item : x) : [item, ...items]; await save('items', items); if(!old)logStock('add',item.id); if(item.availability==='retired'&&old?.availability!=='retired')logStock('out',item.id); render(); $('#editor').close(); $('#message').textContent = '衣物已保存，合身结果基于最新体型快照。';
  } catch (error) { $('#item-error').textContent = error.message || '保存失败'; }
};

$('#export').onclick = async () => { const data = { schema_version: 2, items, profile, body_snapshots: snapshots, wear_entries: window.YiXu.diary() }; const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = '衣序-本地数据.json'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
$('#import').onclick = () => $('#import-file').click();
$('#import-file').onchange = async event => {
  const file = event.target.files[0]; if (!file) return;
  try {
    const result = parseWardrobeImport(await file.text());
    const diary = window.YiXu.mergeDiary(result.data.wear_entries);
    if ((items.length || snapshots.length) && !confirm('导入会覆盖当前浏览器中的衣物、档案和体型快照，穿搭记录将合并去重。请先确认你已导出备份。是否继续？')) return;
    items = result.data.items; profile = result.data.profile; snapshots = result.data.body_snapshots; selectedSnapshotId = latestSnapshot()?.id || '';
    await Promise.all([save('items', items), save('profile', profile), save('body_snapshots', snapshots), save('selected_snapshot_id', selectedSnapshotId)]);
    fillProfileForm(); render(); window.YiXu.restoreDiary(diary);
    const migration = result.report.migrated ? '已从 v1 迁移到 v2。' : '';
    const warnings = result.report.warnings.join(' ');
    $('#message').textContent = `导入完成：${result.report.itemCount} 件衣物、${result.report.snapshotCount} 条体型快照。${migration}${warnings}`;
  } catch (error) { $('#message').textContent = `导入失败：${error.message || '文件格式不正确。'}`; }
  event.target.value = '';
};
async function loadFullDemo() {
  const response = await fetch('/data/demo/full-demo.json');
  if (!response.ok) throw new Error('完整演示数据加载失败。');
  const result = parseWardrobeImport(await response.text());
  let curatedItems = [];
  try { const curatedResponse = await fetch('/data/demo/curated-additions.json'); if (curatedResponse.ok) curatedItems = (await curatedResponse.json()).items || []; } catch { /* 扩展素材加载失败时仍使用基础案例 */ }
  items = [...result.data.items, ...curatedItems.filter(item => !result.data.items.some(base => base.id === item.id))]; profile = result.data.profile; snapshots = result.data.body_snapshots; selectedSnapshotId = snapshots.at(-1)?.id || '';
  await Promise.all([save('items', items), save('profile', profile), save('body_snapshots', snapshots), save('selected_snapshot_id', selectedSnapshotId)]);
  fillProfileForm(); render();
}


window.YiXu = { labels, evaluation, displayImageUrl, edit, getItems: () => items, getSnapshot: () => activeSnapshot(), getProfile: () => profile, getAvatarProfile: () => avatarProfile(), loadFullDemo };
const {updateCloset}=await import('./closet-tools.js');
render();
$('#message').textContent='演示账号 · 仅保存在当前浏览器，请勿录入真实隐私信息。使用 AI 时会将相关素材发送至云端处理。';
await import('./studio.js');
window.dispatchEvent(new Event('studio-ready'));
