import {store as localStorage} from './guest.js';
const displayImageUrl = value => { const url = assetUrl(value); return url.startsWith('/api/cloud/media/') ? url + '?direct=1' : url; };
import { recommendOutfits } from '../packages/domain/recommend.js';

const assetUrl = value => String(value || '').startsWith('data:') || String(value || '').startsWith('/') ? String(value || '') : `/${value}`;
const section = document.createElement('section');
section.id = 'studio';
section.innerHTML = `<div class="studio-heading"><div><p class="eyebrow">DRESS FOR YOUR DAY</p><h2>今天，穿出自己的节奏。</h2><p class="muted">结合城市气候与你的体型快照，自动过滤清洗中与停用单品，只推荐此刻最合身的方案。</p></div></div><div class="context-bar"><div class="city-field"><label>出行城市<input id="city" list="city-options" maxlength="60" value="南京" placeholder="搜索任意城市"></label><datalist id="city-options"><option value="南京"><option value="北京"><option value="上海"><option value="杭州"><option value="成都"><option value="厦门"><option value="广州"><option value="深圳"><option value="武汉"><option value="东京"><option value="巴黎"></datalist><div class="city-quick" aria-label="常用城市"><button type="button" data-city="南京">南京</button><button type="button" data-city="北京">北京</button><button type="button" data-city="上海">上海</button><button type="button" data-city="杭州">杭州</button><button type="button" data-city="成都">成都</button><button type="button" data-city="厦门">厦门</button></div></div><fieldset class="scene-picker"><legend>出行场合</legend><input id="scene" value="日常" hidden><div class="scene-options"><button type="button" class="scene-choice active" data-scene="日常">☕ 日常</button><button type="button" class="scene-choice" data-scene="通勤">▦ 通勤</button><button type="button" class="scene-choice" data-scene="约会">♡ 约会</button><button type="button" class="scene-choice" data-scene="出游">✈ 出游</button><button type="button" class="scene-choice" data-scene="晚宴">◇ 晚宴</button></div></fieldset><label class="temperature-field">体感温度<input id="degrees" type="number" value="23" min="-30" max="50"><small>天气失败时可手动调整</small></label><div class="context-actions"><button id="refresh-looks">刷新天气并生成</button><button id="ai-explain">AI 解读搭配</button></div></div><div id="weather-summary" class="weather-summary" role="status"><div class="weather-hero"><span class="weather-icon">◌</span><div><small>正在同步天气</small><strong>南京</strong><span>网络不可用时可手动填写体感温度</span></div></div><div class="weather-metrics"><div><small>体感</small><b>—</b></div><div><small>降水</small><b>—</b></div><div><small>风速</small><b>—</b></div><div><small>紫外线</small><b>—</b></div></div></div><div id="recommendation-note" class="recommendation-note"></div><div class="studio-layout"><div><div class="section-label">01 / 为你挑选 <span>基于当前衣橱与体型快照</span></div><div id="look-options"></div><div class="selection-box"><h3>这一套的单品</h3><div id="pieces"></div><p id="reason"></p><button id="save-look">收藏这套搭配</button><p id="look-status" role="status"></p></div></div><div><div class="section-label">02 / 看看上身效果 <span>视觉预览仍是示意</span></div><div class="try-stage"><img id="look-image" src="/assets/demo/look-001.png" alt="虚拟人物搭配示意"><div id="no-look" hidden>此组合尚无试穿图<br><small>接入专用试穿模型后生成</small></div><span class="image-caption">虚拟人物示意 · 非本人试穿</span></div><div class="photo-box"><label>上传你的照片（仅本地预览）<input id="person-file" type="file" accept="image/jpeg,image/png,image/webp"></label><img id="person-preview" hidden alt="你上传的原始人物照片"><button id="remove-person" hidden>移除照片</button><p id="person-status" role="status">人脸模型接口尚未启用。照片不会上传，也不会自动变成试穿图。</p></div></div></div>`;
document.querySelector('main').insertBefore(section, document.querySelector('#closet'));
document.querySelector('#closet').hidden = true;
// 操作区在上、天气结果在下；输入框可输入任意目的地，选择框提供快捷城市。
document.querySelector('#weather-summary').before(document.querySelector('.context-bar'));
const cityInput = document.querySelector('#city');
const citySelect = document.createElement('select'); citySelect.id = 'city-select'; citySelect.setAttribute('aria-label', '快捷选择城市');
const regionalCities = {
  '江苏': ['南京', '苏州', '无锡', '常州', '徐州', '南通', '连云港', '淮安', '盐城', '扬州', '镇江', '泰州', '宿迁'], '浙江': ['杭州', '宁波', '温州', '嘉兴', '湖州', '绍兴', '金华', '衢州', '舟山', '台州', '丽水'], '上海': ['上海'], '北京': ['北京'], '天津': ['天津'], '重庆': ['重庆'],
  '广东': ['广州', '深圳', '珠海', '佛山', '东莞', '汕头', '中山', '惠州', '湛江', '江门', '肇庆', '清远', '韶关', '茂名'], '福建': ['厦门', '福州', '泉州', '漳州', '莆田', '宁德', '龙岩', '三明', '南平'], '山东': ['济南', '青岛', '烟台', '潍坊', '威海', '临沂', '淄博', '济宁', '泰安'], '四川': ['成都', '绵阳', '乐山', '宜宾', '德阳', '南充', '泸州', '自贡'], '湖北': ['武汉', '宜昌', '襄阳', '荆州', '黄石', '孝感'],
  '湖南': ['长沙', '株洲', '湘潭', '衡阳', '岳阳', '常德', '郴州', '张家界'], '河南': ['郑州', '洛阳', '开封', '新乡', '南阳', '许昌', '安阳'], '安徽': ['合肥', '芜湖', '蚌埠', '阜阳', '安庆', '黄山', '马鞍山'], '江西': ['南昌', '赣州', '九江', '景德镇', '上饶', '宜春'], '广西': ['南宁', '桂林', '柳州', '北海', '玉林', '梧州'], '云南': ['昆明', '大理', '丽江', '西双版纳', '曲靖', '玉溪'],
  '贵州': ['贵阳', '遵义', '毕节', '六盘水', '安顺'], '陕西': ['西安', '咸阳', '宝鸡', '渭南', '延安', '汉中'], '山西': ['太原', '大同', '晋中', '运城', '长治'], '河北': ['石家庄', '秦皇岛', '唐山', '保定', '邯郸', '廊坊'], '辽宁': ['沈阳', '大连', '鞍山', '丹东', '营口', '锦州'], '吉林': ['长春', '吉林', '延边'], '黑龙江': ['哈尔滨', '齐齐哈尔', '牡丹江', '大庆'],
  '内蒙古': ['呼和浩特', '包头', '赤峰', '鄂尔多斯', '呼伦贝尔'], '宁夏': ['银川', '吴忠', '中卫'], '甘肃': ['兰州', '天水', '酒泉', '张掖', '嘉峪关'], '青海': ['西宁', '海东'], '新疆': ['乌鲁木齐', '喀什', '伊犁', '克拉玛依', '吐鲁番'], '西藏': ['拉萨', '日喀则', '林芝'], '海南': ['海口', '三亚', '儋州'],
  '香港': ['香港'], '澳门': ['澳门'], '台湾': ['台北']
};
window.YiXu.regionalCities = regionalCities;
const provinceSelect = document.createElement('select'); provinceSelect.id = 'province-select'; provinceSelect.setAttribute('aria-label', '选择省份或地区');
provinceSelect.innerHTML = '<option value="">全国 / 地区</option>';
Object.keys(regionalCities).forEach(province => { const option = document.createElement('option'); option.value = province; option.textContent = province; provinceSelect.append(option); });
function fillCityChoices(province = '') { citySelect.replaceChildren(); const cities = province ? regionalCities[province] : [...new Set(Object.values(regionalCities).flat())]; const prompt = document.createElement('option'); prompt.value = ''; prompt.textContent = province ? `选择${province}城市` : '选择热门城市'; citySelect.append(prompt); cities.forEach(city => { const option = document.createElement('option'); option.value = city; option.textContent = city; citySelect.append(option); }); }
function selectCity(city) { const found = Object.entries(regionalCities).find(([, cities]) => cities.includes(city)); if (found) { provinceSelect.value = found[0]; fillCityChoices(found[0]); citySelect.value = city; } cityInput.value = city; }
fillCityChoices();
const cityField = cityInput.closest('.city-field'); const cityLabel = cityInput.parentElement;
cityLabel.textContent = '出行城市 · 气候上下文'; cityInput.type = 'hidden';
cityField.append(provinceSelect, citySelect, cityInput);
document.querySelector('.temperature-field').classList.add('context-temperature-hidden');
document.querySelector('.studio-layout > div:last-child .section-label').innerHTML = '02 / 搭配平铺预览 <span>基于实际单品 · 非人物试穿</span>';
document.querySelector('.try-stage').innerHTML = '<img id="look-image" hidden alt="随机模特 AI 试穿演示"><div id="look-sheet" hidden aria-label="AI 模特三视图试穿演示"></div><div id="outfit-preview"></div><div id="no-look" hidden>当前方案暂无单品图片</div><div id="view-controls" hidden></div><span class="image-caption">单品组合预览 · 非本人试穿</span>';
const flatlayPreview = document.querySelector('#outfit-preview');
const selectionBox = document.querySelector('.selection-box');
const advice = document.createElement('div'); advice.id = 'ai-advice'; advice.hidden = true; advice.innerHTML = '<h3><span class="ai-advice-icon" aria-hidden="true">✦</span>衣序 · AI 穿搭顾问</h3>';
advice.append(selectionBox.querySelector('#reason'));
document.querySelector('#look-options').before(advice);
const scoreRules = document.createElement('aside'); scoreRules.className = 'score-rules'; scoreRules.innerHTML = '<div class="score-rules-head"><span class="score-rules-icon" aria-hidden="true">✦</span><div><strong>AI 穿搭评分引擎</strong><small>视觉语义 × 结构化标签 × 上下文约束</small></div></div><p><b>Qwen3-VL Embedding</b> 将衣物图片与标签编码为视觉向量，用于衡量风格与色彩语义；<b>Qwen-VL 标签</b>补充类别、材质、版型与季节信息。</p><p><b>相似度</b>用于判断风格呼应，<b>互补规则</b>判断类别组合是否合理（如运动裤与高跟鞋会降分）；天气、场合、合身与可穿状态作为不可突破的硬约束。</p><div class="score-weight"><span>天气 <b>25</b></span><span>场合 <b>20</b></span><span>配色 <b>20</b></span><span>风格关系 <b>20</b></span><span>层次 <b>10</b></span><span>合身 <b>5</b></span></div>';
document.querySelector('#look-options').after(scoreRules);
const moreRecommendations = document.createElement('section'); moreRecommendations.id = 'more-recommendations'; moreRecommendations.hidden = true;
moreRecommendations.innerHTML = '<div class="more-recommendations-head"><div><b>更多适合你的搭配</b><small>点击两侧箭头横向浏览</small></div><span>MORE LOOKS</span></div><div class="more-look-viewport"><button type="button" class="more-look-arrow more-look-prev" aria-label="查看前面的搭配">‹</button><div class="more-look-rail" aria-label="更多穿搭推荐"></div><button type="button" class="more-look-arrow more-look-next" aria-label="查看后面的搭配">›</button></div>';
const moreRail = moreRecommendations.querySelector('.more-look-rail');
moreRecommendations.querySelector('.more-look-prev').onclick = () => moreRail.scrollBy({ left: -Math.max(260, moreRail.clientWidth * 0.72), behavior: 'smooth' });
moreRecommendations.querySelector('.more-look-next').onclick = () => moreRail.scrollBy({ left: Math.max(260, moreRail.clientWidth * 0.72), behavior: 'smooth' });
// 更多推荐独占双栏下方的整行，不压缩或改变方案 1–3 与右侧预览。
document.querySelector('.studio-layout').after(moreRecommendations);
const lookDetails = document.createElement('div'); lookDetails.id = 'look-details'; lookDetails.innerHTML = '<strong>本套单品</strong>';
const saveLookButton = selectionBox.querySelector('#save-look'); saveLookButton.textContent = '♡ 收藏'; saveLookButton.setAttribute('aria-label', '收藏这套搭配');
lookDetails.append(selectionBox.querySelector('#pieces'));
const favoriteRow = document.createElement('div');
favoriteRow.className = 'favorite-row';
favoriteRow.append(saveLookButton,selectionBox.querySelector('#look-status'));
document.querySelector('#look-options').after(favoriteRow);
document.querySelector('.try-stage').append(lookDetails);
const mobilePiecesToggle = document.createElement('button');
mobilePiecesToggle.className = 'mobile-pieces-toggle';
mobilePiecesToggle.textContent = '查看本套单品';
mobilePiecesToggle.setAttribute('aria-expanded', 'false');
mobilePiecesToggle.setAttribute('aria-controls', 'look-details');
mobilePiecesToggle.onclick = () => {
  const expanded = lookDetails.classList.toggle('mobile-expanded');
  mobilePiecesToggle.setAttribute('aria-expanded', String(expanded));
  mobilePiecesToggle.textContent = expanded ? '收起本套单品' : '查看本套单品';
};
document.querySelector('.try-stage').append(mobilePiecesToggle);
selectionBox.remove();
const tryOnAction = document.createElement('div'); tryOnAction.className = 'tryon-action'; tryOnAction.innerHTML = '<button id="generate-tryon" type="button">用 Qwen-Image 生成上身效果</button><span class="tryon-quick-status" role="status"></span>';
document.querySelector('.try-stage').before(tryOnAction);
// 课程演示只保留 AI 模特试穿，移除尚未接入的人像上传入口。
document.querySelector('.photo-box').remove();

const exactTryOnSheets = new Map([
  ['demo-bottom-black|demo-shoes-white|demo-top-white', 'tryon-sheet-01.png'],
  ['demo-bottom-gray|demo-shoes-black|demo-top-shirt', 'tryon-sheet-02.png'],
  ['demo-bottom-denim|demo-shoes-black|demo-top-knit', 'tryon-sheet-03.png'],
  ['demo-bottom-plaid-skirt|demo-shoes-ballet|demo-top-striped', 'tryon-sheet-06.png'],
  ['demo-bottom-black|demo-shoes-black|demo-top-shirt', 'tryon-sheet-10.png'],
  ['demo-bottom-gray|demo-shoes-ballet|demo-top-knit', 'tryon-sheet-11.png'],
  ['demo-bottom-denim|demo-shoes-white|demo-top-white', 'tryon-sheet-12.png'],
  ['demo-bottom-plaid-skirt|demo-shoes-ballet|demo-top-shirt', 'tryon-sheet-13.png'],
  ['demo-bottom-black|demo-outer-puffer|demo-shoes-white|demo-top-knit', 'tryon-sheet-14.png']
]);
function outfitSignature(outfit) { return outfit.pieces.map(piece => piece.id).sort().join('|'); }
function savedTryOnImages() { try { return JSON.parse(localStorage.getItem('yixu-tryon-images') || '{}'); } catch { return {}; } }
function saveTryOnImage(outfit, imageUrl) { try { const saved = savedTryOnImages(); saved[outfitSignature(outfit)] = imageUrl; localStorage.setItem('yixu-tryon-images', JSON.stringify(saved)); } catch { /* cache is optional */ } }
const nav = document.createElement('button');
nav.dataset.tab = 'studio'; nav.textContent = '搭配与试穿'; document.querySelector('nav').prepend(nav);
document.querySelectorAll('[data-tab]').forEach(button => { button.classList.toggle('active', button === nav); button.onclick = () => { document.querySelectorAll('[data-tab]').forEach(item => item.classList.toggle('active', item === button)); for (const id of ['studio', 'closet', 'profile', 'calendar', 'report']) document.getElementById(id).hidden = id !== button.dataset.tab; openPage(button.dataset.tab); }; });

let recommendations = [], current = 0, moreCurrent = null, weatherState = null;
function savedCity() { return window.YiXu.getProfile?.()?.fields?.city?.value?.trim() || '南京'; }
selectCity(savedCity());
provinceSelect.onchange = () => { fillCityChoices(provinceSelect.value); };
citySelect.onchange = () => { if (!citySelect.value) return; selectCity(citySelect.value); refreshWeatherAndGenerate(); };
document.querySelectorAll('[data-city]').forEach(button => { button.onclick = () => { selectCity(button.dataset.city); refreshWeatherAndGenerate(); }; });
document.querySelectorAll('.scene-choice').forEach(button => { button.onclick = () => { document.querySelector('#scene').value = button.dataset.scene; document.querySelectorAll('.scene-choice').forEach(choice => choice.classList.toggle('active', choice === button)); generate(); }; });
document.querySelector('#degrees').onchange = () => { weatherState = null; document.querySelector('#weather-summary').classList.add('weather-error'); document.querySelector('#weather-summary').textContent = '已切换为手动体感温度。点击“刷新天气并生成”可恢复城市实时天气。'; generate(); };
document.querySelector('#city').onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); refreshWeatherAndGenerate(); } };
function currentContext() { return { sceneName: document.querySelector('#scene').value, degrees: Number(document.querySelector('#degrees').value), weather: weatherState }; }
function aiOutfitPayload(outfits) { return outfits.map(outfit => ({ ...outfit, pieces: outfit.pieces.map(piece => { const item = window.YiXu.getItems().find(candidate => candidate.id === piece.id) || {}; const tags = item.ai_tags || {}; return { ...piece, colors: tags.colors || item.colors || [], styles: tags.styles || item.styles || [], material: tags.material || '', silhouette: tags.silhouette || '' }; }) })); }
import { studioAssets, openPage, logRecommendations, recordWear, composeWear } from './journal.js';
const wear = document.createElement('button');
wear.textContent = '今天穿这套';
wear.id = 'wear-now';
favoriteRow.prepend(wear);
const compose=document.createElement('button');
compose.id='compose-wear';
compose.type='button';
compose.textContent='自我搭配';
compose.onclick=()=>composeWear(currentContext().sceneName);
saveLookButton.after(compose);
wear.onclick = () => {
  const outfit = recommendations[current];
  if (outfit) recordWear(outfit,currentContext().sceneName);
};
const overview=document.createElement('div');
overview.id='look-value';
document.querySelector('.try-stage').before(overview);
const sceneFeedback=document.createElement('small');
sceneFeedback.id='scene-feedback';
sceneFeedback.setAttribute('aria-live','polite');
document.querySelector('.scene-options').before(sceneFeedback);
const studioStyle=document.createElement('style');
studioStyle.textContent=`
#engine-card{position:fixed;inset:70px 4vw auto auto;margin:0;padding:20px 24px;background:#fffaf4;color:#583728;border:1px solid #eddace;border-radius:18px;box-shadow:0 14px 48px #54322022;max-width:90vw;white-space:normal;font:14px/1.65 system-ui}
#engine-card p{margin:8px 0 0}
#scene-feedback{display:block;font-size:12px;line-height:1.6;color:#965032;margin:0 0 8px;white-space:normal}
#look-value,#studio .asset-line{display:block;color:#954628;font-size:12px;line-height:1.65;white-space:normal;margin:6px 0}
#look-value{padding:9px 14px;background:#fbf0e6;border-radius:12px;margin-bottom:12px}
#look-value:empty{display:none}
#studio #look-options{height:auto;grid-auto-rows:auto}
#studio .look-option{height:auto}
#studio .more-look-card{display:flex;flex-direction:column;cursor:pointer}
#studio .more-look-card>strong,#studio .more-look-grid,#studio .more-look-meta{width:100%}
#studio .more-actions{display:flex;gap:5px;margin-top:auto;padding-top:10px;width:100%}
#studio .more-actions button{flex:1;padding:8px 0;border-radius:9px;font-size:12px;white-space:nowrap;background:#a54930;color:white;border:0}
#studio .more-actions button+button{background:#f7e9df;color:#883f28}
#studio .asset-advice{display:block;border-top:1px solid #e9d3c5;margin-top:9px;padding-top:9px}
#studio .look-option.chosen .asset-line{color:inherit}
`;
document.head.append(studioStyle);
const money=n=>n==null?'待补充':'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2});
let metrics=[],season='',simulated=false;
function refreshAssets(){
  const data=studioAssets(),{sceneName}=currentContext();
  const degrees=weatherState?.apparentTemperature??currentContext().degrees;
  simulated=data.simulated;
  const month=new Date().getMonth();
  season=degrees<10?'冬':degrees>=22?'夏':month>=1&&month<=6?'春':'秋';
  const priorities={通勤:'利落、'+(degrees<18?'保暖':'舒适')+'、无过度装饰',日常:'舒适、易活动',约会:'柔和、协调',出游:'轻便、方便走动',晚宴:'精致、得体'};
  sceneFeedback.textContent=(sceneName==='通勤'?'已按通勤硬约束过滤':'已切换至'+sceneName)+'，当前优先推荐'+priorities[sceneName]+'的搭配。';
  const message=document.querySelector('#message');
  if(message.dataset.cloudReady&&(!message.textContent||message.textContent===message.dataset.studioSummary)){
    const usable=[...data.assets.values()].filter(r=>r.ready&&r.seasons.includes(season)).length;
    message.textContent=message.dataset.studioSummary='已同步云端衣橱：'+data.assets.size+' 件资产，'+season+'季可用 '+usable+' 件。';
  }
  metrics=recommendations.map(o=>{
    const rows=o.pieces.map(p=>data.assets.get(p.id));
    const sum=k=>rows.every(r=>r?.[k]!=null)?rows.reduce((s,r)=>s+r[k],0):null;
    const price=sum('price'),cpw=sum('cpw');
    const next=price==null?null:rows.reduce((total,r)=>total+r.price/(r.n+1),0);
    const drop=cpw>0?((cpw-next)/cpw*100).toFixed(2)+'%':null;
    return {rows,price,cpw,next,drop,idle:rows.filter(r=>r?.idle)};
  });
}
function costLabel(m){
  return m.cpw!=null?money(m.cpw):m.price==null?'待补价格':'待首次记录';
}
function assetAdvice(m){
  const ranked=m.rows.filter(r=>r.cpw!=null).sort((a,b)=>b.cpw-a.cpw);
  const idle=m.idle.slice().sort((a,b)=>b.gap-a.gap)[0];
  const focus=idle||ranked[0];
  const fresh=m.rows.filter(r=>!r.n);
  const parts=[];
  if(focus){
    const intro=focus.item.name+(idle?'已有 '+focus.gap+' 天未穿，':'在本套已记录单品中单次成本最高，')+'累计穿了 '+focus.n+' 次。';
    parts.push(intro);
    if(m.cpw>0&&focus.cpw>0)parts.push('这件占整套单次成本的 '+Math.round(100*focus.cpw/m.cpw)+'%。');
    if(focus.cpw!=null&&focus.price>0)parts.push('再穿一次，这件的单次成本将从 '+money(focus.cpw)+' 降至 '+money(focus.price/(focus.n+1))+'。');
  }
  if(fresh.length)parts.push(fresh[0].item.name+(fresh.length>1?'等 '+fresh.length+' 件':'')+'暂无穿着记录，实际穿出后可点「今天穿这套」记录首次使用。');
  else if(m.drop)parts.push('整套再穿一次，单次成本合计将从 '+money(m.cpw)+' 降至 '+money(m.next)+'，下降 '+m.drop+'。');
  else if(m.cpw===0)parts.push('本套单次成本为 ¥0。');
  else parts.push('补齐购买价格后，可比较各件的单次成本。');
  return parts.join('');
}
function consultant(outfit){
  const b=outfit.breakdown,{sceneName,degrees}=currentContext();
  const temp=weatherState?.apparentTemperature??degrees;
  const m=metrics[current],outer=m.rows.find(r=>r.item.category==='outerwear')?.item;
  const dims=[['天气',b.weather,25],['场合',b.scene,20],['配色',b.colors,20],['风格',b.style,20],['层次',b.layering,10],['合身',b.fit,5]];
  const format=([name,n,max])=>name+'（'+n+'/'+max+'）';
  const strong=dims.filter(x=>x[1]/x[2]>=0.75).sort((a,b)=>b[1]/b[2]-a[1]/a[2]).slice(0,3);
  const weak=dims.slice().sort((a,b)=>(b[2]-b[1])-(a[2]-a[1]))[0];
  const tips={天气:temp<10?(outer?'以'+outer.name+'作为外层，':'建议补一件防风外套，')+'长时间在户外时，用围巾护住领口，内搭选贴身保暖款。':temp>=25?'午后外出优先选透气面料，进空调房再加薄外搭。':'早晚温差较大时，选一件便于穿脱的薄外套。',场合:'可以保留主体搭配，先把鞋履换成更适合'+sceneName+'的款式。',配色:'建议让鞋履呼应上装或下装的主色，减少大面积撞色。',风格:'保留一件有设计感的单品，其余选简洁版型，让视觉重点更集中。',层次:'建议增加一件便于穿脱的外层，兼顾室内外温差。'};
  const intro=(weatherState?.city||cityInput.value)+(weatherState?'体感 ':'手动温度 ')+temp+'℃ · '+sceneName+'推荐 '+b.total+'/100 分。';
  const match=strong.length?'这套组合通过了尺码与可穿状态筛选，'+strong.map(format).join('、')+'表现较好。':'';
  return intro+match+(weak[1]<weak[2]?'主要失分在'+format(weak)+'。'+tips[weak[0]]:'各项均为满分，适合直接穿出门。');
}
function generate() {
  const context = currentContext();
  const items=window.YiXu.getItems().filter(i=>context.sceneName!=='通勤'||!/沙滩|拖鞋|泳装|礼服|亮片|运动短裤/.test(i.name));
  const result = recommendOutfits({ items, snapshot: window.YiXu.getSnapshot(), ...context });
  recommendations = result.outfits; current = 0; moreCurrent = null;

  const note = document.querySelector('#recommendation-note');
  note.innerHTML = result.outfits.length
    ? `已排除 ${result.excludedTight.length} 件不合身衣物。当前使用的体型快照来自衣橱页选择。${result.alerts?.length ? ` 提醒：${result.alerts.join(' ')}` : ''}<div class="score-engine-inline"><b>✦ AI 穿搭评分引擎</b><span>Qwen3-VL 视觉向量 + 衣物标签相似度 + 风格互补规则 + 天气/场合/合身硬约束</span><small>天气 25 · 场合 20 · 配色 20 · 风格关系 20 · 层次 10 · 合身 5</small></div>`
    : '暂时无法形成完整搭配：请为可穿的上衣、下装、鞋履补齐实测尺寸。';
  logRecommendations(recommendations.slice(0,3),context.sceneName,'studio');
  renderRecommendations();
}
function renderRecommendations() {
  refreshAssets();
  const root = document.querySelector('#look-options'); root.replaceChildren();
  recommendations.slice(0, 3).forEach((outfit, index) => { const button = document.createElement('button'); button.className = `look-option${index === current ? ' chosen' : ''}`; const compatibility = Number.isFinite(outfit.compatibility?.total) ? ` <em class="outfit-score">穿搭打分 ${outfit.compatibility.total}/100</em>` : ''; const benchmark = index === 0 ? ' <em class="benchmark-badge">高分示范</em>' : ''; button.innerHTML = `<span class="look-number">0${index + 1}</span><span><strong>${outfit.title || `今日衣橱精选 · ${String(index + 1).padStart(2, '0')}`}${benchmark}${compatibility}${Number.isFinite(outfit.styleScore) ? ` <em>风格 ${outfit.styleScore}</em>` : ''}</strong><small>${outfit.pieces.map(piece => piece.name).join(' · ')}</small></span><span>↗</span>`; const m=metrics[index];
    const line=document.createElement('small');line.className='asset-line';
    line.textContent='💰 本套单次成本 '+costLabel(m)+(m.next==null?'':(m.drop?' · 再穿一次降至 ':' · 穿后预计 ')+money(m.next));
    line.append(document.createElement('br'),'🔄 可激活 '+m.idle.length+' 件闲置'+(m.idle.length?'（'+m.idle.map(r=>r.item.name).join('、')+'）':'')+(simulated?' · 含演示':''));
    button.children[1].append(line);
    button.onclick = () => { current = index; moreCurrent=null;renderRecommendations();if(mobilePiecesToggle.offsetWidth&&!lookDetails.classList.contains('mobile-expanded'))mobilePiecesToggle.click();overview.scrollIntoView({behavior:'smooth',block:'center'}); }; root.append(button); });
  renderMoreRecommendations();
  const outfit = recommendations[current]; const pieces = document.querySelector('#pieces'); pieces.replaceChildren();
  const m=metrics[current];
  overview.textContent=m?'方案 '+String(current+1).padStart(2,'0')+' · 资产总值 '+money(m.price)+' · 单次成本 '+costLabel(m)+(m.drop?' · 穿后预计下降 '+m.drop:m.next!=null?' · 穿后预计 '+money(m.next):'')+(simulated?' · 含演示':''):'';
  wear.disabled = saveLookButton.disabled = !outfit;
  document.querySelector('#look-status').textContent = '';
  if (!outfit) {
    for (const selector of ['#look-image','#look-sheet','#view-controls','#outfit-preview']) document.querySelector(selector).hidden = true;
    document.querySelector('#no-look').textContent = '暂无适合的搭配';
    document.querySelector('.image-caption').textContent = '';
    document.querySelector('#ai-advice').hidden = true; document.querySelector('#reason').textContent = ''; document.querySelector('#outfit-preview').replaceChildren(); document.querySelector('#no-look').hidden = false; return; }
  for (const piece of outfit.pieces) {
    const item = window.YiXu.getItems().find(candidate => candidate.id === piece.id);
    const category = canonicalCategory(item?.category || piece.category);
    const row = document.createElement('div'); row.className = 'piece-card';
    const name = document.createElement('p'); name.textContent = `${piece.category}：${piece.name}`; row.append(name);
    const imagePath = item?.image_path || fallbackGarmentImages[category];
    if (imagePath) { const image = document.createElement('img'); image.src = displayImageUrl(imagePath); image.alt = `${piece.name}单品图`; row.append(image); }
    pieces.append(row);
  }
  // 默认先展示由推荐引擎生成的解释，避免用户必须点击才能理解为何被推荐。
  renderAiAdvice(consultant(outfit));
  document.querySelector('#ai-advice').hidden = false;
  const preview = document.querySelector('#outfit-preview'); preview.replaceChildren(); preview.hidden = false;
  for (const piece of outfit.pieces) {
    const item = window.YiXu.getItems().find(candidate => candidate.id === piece.id);
    const category = canonicalCategory(item?.category || piece.category);
    const imagePath = item?.image_path || fallbackGarmentImages[category];
    if (!imagePath) continue;
    const flatlayPiece = document.createElement('figure'); flatlayPiece.className = 'flatlay-piece';
    const image = document.createElement('img'); image.src = displayImageUrl(imagePath); image.alt = `${piece.name}平铺图`;
    const caption = document.createElement('figcaption'); caption.textContent = `${piece.category}：${piece.name}`;
    flatlayPiece.append(image, caption); preview.append(flatlayPiece);
  }
  document.querySelector('#no-look').hidden = false;
  const signature = outfitSignature(outfit);
  const generatedImage = savedTryOnImages()[signature] || null;
  const sheet = exactTryOnSheets.get(signature) || null;
  const tryOn = document.querySelector('#look-image'); const sheetView = document.querySelector('#look-sheet');
  tryOn.hidden = true; sheetView.hidden = true;
  if (generatedImage) { tryOn.src = generatedImage; tryOn.hidden = false; preview.hidden = true; document.querySelector('#no-look').hidden = true; document.querySelector('.image-caption').textContent = '已生成 AI 上身效果'; }
  else if (sheet) { preview.hidden = true; sheetView.hidden = false; document.querySelector('#no-look').hidden = true; sheetView.style.backgroundImage = `url(/assets/demo/${sheet})`; sheetView.style.backgroundPosition = '0% 0%'; document.querySelector('.image-caption').textContent = 'AI 随机模特试穿 · 正面 / 侧面 / 背面'; }
  else { preview.hidden = preview.childElementCount === 0; document.querySelector('#no-look').hidden = preview.childElementCount > 0; document.querySelector('#no-look').innerHTML = '尚未生成上身效果<br><small>可点击下方按钮生成</small>'; document.querySelector('.image-caption').textContent = '本套单品平铺 · 从左到右查看'; document.querySelector('#look-status').textContent = ''; }
  const controls = document.querySelector('#view-controls'); controls.replaceChildren(); controls.hidden = !sheet;
  if (sheet) for (const [label, position] of [['正面', '0% 0%'], ['侧面', '50% 0%'], ['背面', '100% 0%']]) { const button = document.createElement('button'); button.textContent = label; button.onclick = () => { sheetView.style.backgroundPosition = position; controls.querySelectorAll('button').forEach(item => item.classList.toggle('active-view', item === button)); }; controls.append(button); }
}

function renderMoreRecommendations() {
  const extra = recommendations.slice(3); const rail = moreRecommendations.querySelector('.more-look-rail'); rail.replaceChildren(); moreRecommendations.hidden = !extra.length;
  extra.forEach((outfit, extraIndex) => {
    const index = extraIndex + 3; const card = document.createElement('article'); card.className = `more-look-card${index === moreCurrent ? ' chosen' : ''}`;
    const meta = document.createElement('div'); meta.className = 'more-look-meta'; meta.innerHTML = `<span>方案 ${String(index + 1).padStart(2, '0')}</span><b>${outfit.compatibility?.total ?? '—'} 分</b>`;
    const grid = document.createElement('div'); grid.className = 'more-look-grid';
    outfit.pieces.slice(0, 4).forEach(piece => { const item = window.YiXu.getItems().find(candidate => candidate.id === piece.id); const category = canonicalCategory(item?.category || piece.category); const image = document.createElement('img'); const imagePath = item?.image_path || fallbackGarmentImages[category]; image.src = displayImageUrl(imagePath); image.alt = piece.name; grid.append(image); });
    while (grid.childElementCount < 4) { const blank = document.createElement('span'); blank.className = 'more-look-blank'; grid.append(blank); }
    const title = document.createElement('strong'); title.textContent = outfit.title || `更多穿搭方案 ${index + 1}`; const pieces = document.createElement('small'); pieces.textContent = outfit.pieces.map(piece => piece.name).join(' · ');
    const actions=document.createElement('div');actions.className='more-actions';
    const tryButton=document.createElement('button'),details=document.createElement('button');
    tryButton.type=details.type='button';
    tryButton.textContent='一键试穿';details.textContent='查看构成';
    actions.append(tryButton,details);card.append(meta,grid,title,pieces,actions);
    card.onclick=event=>{
      const tryNow=tryButton.contains(event.target);
      const generateButton=document.querySelector('#generate-tryon');
      if(tryNow&&generateButton.disabled){overview.scrollIntoView({block:'center'});return;}
      current=moreCurrent=index;renderRecommendations();
      if(mobilePiecesToggle.offsetWidth&&lookDetails.classList.contains('mobile-expanded')===tryNow)mobilePiecesToggle.click();
      overview.scrollIntoView({behavior:'smooth',block:'center'});
      if(tryNow&&!savedTryOnImages()[outfitSignature(outfit)]&&!exactTryOnSheets.has(outfitSignature(outfit)))generateButton.click();
    };
    rail.append(card);
  });
}

function weatherIcon(code, rainy = false) {
  if (rainy || (Number(code) >= 51 && Number(code) <= 67) || (Number(code) >= 80 && Number(code) <= 82)) return '☔';
  if (Number(code) >= 71 && Number(code) <= 86) return '❄';
  if (Number(code) >= 95) return '⚡';
  if (Number(code) === 0) return '☀';
  if (Number(code) === 1) return '🌤';
  if (Number(code) === 2) return '⛅';
  if (Number(code) === 3) return '☁';
  if (Number(code) === 45 || Number(code) === 48) return '🌫';
  return '☁';
}
function weatherIconKind(code, rainy = false) {
  if (rainy || (Number(code) >= 51 && Number(code) <= 67) || (Number(code) >= 80 && Number(code) <= 82)) return 'rain';
  if (Number(code) >= 71 && Number(code) <= 86) return 'snow';
  if (Number(code) >= 95) return 'storm';
  if (Number(code) === 0) return 'sun';
  if (Number(code) === 1) return 'partly';
  if (Number(code) === 2 || Number(code) === 3) return 'cloud';
  if (Number(code) === 45 || Number(code) === 48) return 'mist';
  return 'cloud';
}
function weatherIconSvg(code, rainy = false) {
  const kind = weatherIconKind(code, rainy);
  const cloud = '<path d="M16 34h28c6 0 10-4 10-9s-4-9-10-9c-2-7-8-11-15-11-8 0-15 6-16 14-6 0-11 4-11 9s5 6 14 6Z" fill="currentColor" opacity=".96"/>';
  if (kind === 'sun') return '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="12" fill="currentColor"/><g stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M32 6v7M32 51v7M6 32h7M51 32h7M13 13l5 5M46 46l5 5M51 13l-5 5M18 46l-5 5"/></g></svg>';
  if (kind === 'partly') return '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="23" cy="21" r="11" fill="currentColor" opacity=".9"/><g stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".85"><path d="M23 4v5M7 21h5M12 10l4 4M34 10l-4 4"/></g><path d="M18 43h30c6 0 10-4 10-9s-4-9-10-9c-2-7-8-11-15-11-8 0-15 6-16 14-6 0-11 4-11 9s5 6 12 6Z" fill="currentColor" opacity=".98"/></svg>';
  if (kind === 'rain') return `<svg viewBox="0 0 64 64" aria-hidden="true">${cloud}<g stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M23 42l-3 8M34 42l-3 8M45 42l-3 8"/></g></svg>`;
  if (kind === 'snow') return `<svg viewBox="0 0 64 64" aria-hidden="true">${cloud}<g stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M23 43v10m-4-7 8 4m0-4-8 4M40 43v10m-4-7 8 4m0-4-8 4"/></g></svg>`;
  if (kind === 'storm') return `<svg viewBox="0 0 64 64" aria-hidden="true">${cloud}<path d="M34 39l-7 12h8l-4 10 12-16h-8l5-6Z" fill="currentColor"/></svg>`;
  if (kind === 'mist') return '<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M12 21h40M8 32h48M15 43h34"/></g></svg>';
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${cloud}</svg>`;
}
function cityLandmark(city = '') {
  const landmarks = {
    '南京': ['明城墙', '⌂'], '北京': ['天坛', '⌂'], '上海': ['陆家嘴天际线', '▥'], '杭州': ['西湖·雷峰塔', '♜'],
    '苏州': ['园林飞檐', '⌂'], '成都': ['锦里屋檐', '⌂'], '厦门': ['鼓浪屿', '⌁'], '广州': ['广州塔', '⌇'],
    '深圳': ['湾区天际线', '▥'], '武汉': ['黄鹤楼', '♜'], '重庆': ['山城吊脚楼', '⌂'], '天津': ['海河之眼', '◉'],
    '青岛': ['五四广场', '◢'], '三亚': ['椰林海岸', '⌁'], '海口': ['骑楼街景', '⌂'], '昆明': ['滇池远山', '⌁'],
    '西安': ['大雁塔', '♜'], '长沙': ['橘子洲', '⌁'], '福州': ['三坊七巷', '⌂'], '宁波': ['三江口', '⌁']
  };
  const [name, mark] = landmarks[city] || ['城市天际线', '▥'];
  return { name, mark };
}
function cityHourKey(timezone) {
  try {
    const fields = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const value = type => fields.find(field => field.type === type)?.value || '00';
    return `${value('year')}-${value('month')}-${value('day')}T${value('hour')}:00`;
  } catch { return null; }
}
function renderWeatherSummary(weather) {
  const summary = document.querySelector('#weather-summary');
  summary.classList.remove('weather-error');
  summary.replaceChildren();
  const hero = document.createElement('div'); hero.className = 'weather-hero';
  const currentRow = document.createElement('div'); currentRow.className = 'weather-current-row';
  const icon = document.createElement('span'); icon.className = `weather-icon weather-${weatherIconKind(weather.weatherCode, weather.isRainy)}`; icon.innerHTML = weatherIconSvg(weather.weatherCode, weather.isRainy); icon.setAttribute('aria-label', weather.condition || '当前天气');
  const copy = document.createElement('div'); const meta = document.createElement('small'); const today = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' }).format(new Date()); meta.textContent = `${today} · ${weather.admin1 || weather.country || '当前城市'} · ${weather.cached ? '15 分钟缓存' : '刚刚更新'}`; const title = document.createElement('strong'); title.textContent = `${weather.city} · ${weather.condition}`; const range = document.createElement('span'); range.textContent = `今日 ${weather.temperatureMin ?? '—'}° ~ ${weather.temperatureMax ?? '—'}° · 当前 ${weather.temperature ?? '—'}°`;
  copy.append(meta, title, range); hero.append(icon, copy);
  const metrics = document.createElement('div'); metrics.className = 'weather-metrics';
  for (const [label, value] of [['体感', `${weather.apparentTemperature ?? '—'}°`], ['降水', `${weather.rainProbability ?? '—'}%`], ['风速', `${weather.windSpeed ?? '—'} km/h`], ['紫外线', weather.uvIndex ?? '—']]) { const metric = document.createElement('div'); const metricLabel = document.createElement('small'); const metricValue = document.createElement('b'); metricLabel.textContent = label; metricValue.textContent = String(value); metric.append(metricLabel, metricValue); metrics.append(metric); }
  const landmark = cityLandmark(weather.city);
  const landmarkCard = document.createElement('div'); landmarkCard.className = 'city-landmark';
  landmarkCard.setAttribute('aria-label', `${weather.city}城市意象：${landmark.name}`);
  landmarkCard.innerHTML = `<i aria-hidden="true">${landmark.mark}</i><span>${landmark.name}</span>`;
  currentRow.append(hero, metrics, landmarkCard); summary.append(currentRow);
  if (Array.isArray(weather.hourly) && weather.hourly.length) {
    const hourly = document.createElement('div'); hourly.className = 'weather-hourly';
    const title = document.createElement('p'); title.textContent = '未来 24 小时'; hourly.append(title);
    const rail = document.createElement('div'); rail.className = 'weather-hourly-rail';
    const nowKey = cityHourKey(weather.timezone);
    const visibleHours = nowKey ? weather.hourly.filter(hour => String(hour.time) >= nowKey).slice(0, 24) : weather.hourly.slice(0, 24);
    visibleHours.forEach((hour, index) => {
      const card = document.createElement('div'); card.className = `weather-hour${index === 0 ? ' current-hour' : ''}`;
      const clock = document.createElement('small'); clock.textContent = index === 0 ? '现在' : String(hour.time || '').slice(11, 16);
      const condition = document.createElement('span'); condition.className = 'hour-icon'; condition.textContent = weatherIcon(hour.weatherCode, Number(hour.rainProbability) >= 50);
      const temperature = document.createElement('b'); temperature.textContent = hour.temperature == null ? '—' : `${Math.round(hour.temperature)}°`;
      const rain = document.createElement('i'); rain.textContent = hour.rainProbability == null ? '' : `☂ ${hour.rainProbability}%`;
      card.append(clock, condition, temperature, rain); rail.append(card);
    });
    hourly.append(rail); summary.append(hourly);
  }
}
async function refreshWeatherAndGenerate() {
  const city = document.querySelector('#city').value.trim();
  const button = document.querySelector('#refresh-looks');
  const summary = document.querySelector('#weather-summary');
  if (!city) { summary.classList.add('weather-error'); summary.textContent = '请先输入城市名称；也可以直接手动填写体感温度。'; weatherState = null; generate(); return; }
  button.disabled = true; button.textContent = '正在读取天气…'; summary.classList.remove('weather-error'); summary.textContent = `正在读取${city}的天气…`;
  try {
    const response = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
    const weather = await response.json();
    if (!response.ok) throw Error(weather.error || '天气服务暂时不可用');
    weatherState = { ...weather, isRainy: Number(weather.rainProbability) >= 50 || Number(weather.precipitation) > 0.1 };
    if (weather.apparentTemperature != null && weather.apparentTemperature !== '' && Number.isFinite(Number(weather.apparentTemperature))) document.querySelector('#degrees').value = String(Math.round(Number(weather.apparentTemperature)));
    renderWeatherSummary(weatherState);
  } catch (error) {
    weatherState = null; summary.classList.add('weather-error'); summary.textContent = `${error.message || '天气读取失败'}；已使用手动体感温度生成搭配。`;
  } finally { button.disabled = false; button.textContent = '刷新天气并生成'; if (document.querySelector('#degrees').reportValidity()) generate(); }
}
document.querySelector('#refresh-looks').onclick = refreshWeatherAndGenerate;
function renderAiAdvice(text) {
  const target = document.querySelector('#reason'); target.replaceChildren();
  const outfit = recommendations[current];
  const weather = weatherState || {};
  const keywords = [document.querySelector('#scene').value, weather.city, weather.condition, `${weather.apparentTemperature ?? weather.temperature ?? ''}°`, ...(outfit?.pieces || []).map(piece => piece.name), '降水', '下雨', '雨天', '防水', '保暖', '温差', '紫外线', '防晒', '风大', '通勤', '约会', '休闲', '叠搭'].filter(Boolean).sort((left, right) => right.length - left.length);
  const matcher = new RegExp(`(${[...new Set(keywords)].map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  for (const part of String(text).split(matcher)) { if (!part) continue; const isKey = keywords.includes(part); const node = document.createElement(isKey ? 'strong' : 'span'); node.textContent = part; target.append(node); }
  const asset=document.createElement('span');asset.className='asset-advice';
  const label=document.createElement('strong');label.textContent=simulated?'衣橱利用 · 含演示数据　':'衣橱利用　';
  asset.append(label,assetAdvice(metrics[current]));target.append(asset);
}
document.querySelector('#ai-explain').onclick = async () => {
  const button = document.querySelector('#ai-explain');
  if (!recommendations.length) return;
  const selected=recommendations[current];
  button.disabled = true; button.textContent = 'AI 正在解读…';
  try {
    const style=window.YiXu.getProfile?.()?.fields?.style?.value||'';
    const response=await fetch('/api/ai/outfit-ranking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...currentContext(),outfits:aiOutfitPayload([selected]),style:style+'。请针对这套衣服给出一个具体的搭配建议，不重复评分。'})});
    const result=await response.json();
    if(selected!==recommendations[current])return;
    if (!response.ok) throw Error(result.error || 'AI 解读失败');

    renderAiAdvice(consultant(selected)+(result.ranking?.[0]?.reason||''));
    document.querySelector('#ai-advice').hidden = false;
    document.querySelector('#look-status').textContent = result.mode === 'deepseek-style-rank' ? '已生成 AI 搭配解读。' : '已按本地评分解读。';
  } catch (error) { document.querySelector('#look-status').textContent = error.message || 'AI 解读失败。'; }
  finally { button.disabled = false; button.textContent = '刷新 AI 解读'; }
};

document.querySelector('#save-look').onclick = () => { const outfit = recommendations[current]; if (!outfit) return; try { const saved = JSON.parse(localStorage.getItem('yixu-saved-looks') || '[]'); saved.push({ outfit, ...currentContext(), created_at: new Date().toISOString(), engine: 'local-rules-v1' }); localStorage.setItem('yixu-saved-looks', JSON.stringify(saved)); window.YiXu.diaryChanged(); document.querySelector('#look-status').textContent = `已收藏到当前浏览器，共 ${saved.length} 套。`; } catch { document.querySelector('#look-status').textContent = '收藏失败：浏览器存储不可用。'; } };

function fileAsDataUrl(file) {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onerror = () => reject(Error('图片读取失败')); reader.onload = () => resolve(reader.result); reader.readAsDataURL(file); });
}
async function imagePathAsDataUrl(imagePath) {
  if (imagePath.startsWith('data:image/')) return imagePath;
  const response = await fetch(assetUrl(imagePath));
  if (!response.ok) throw Error('衣物图片读取失败');
  return fileAsDataUrl(await response.blob());
}
async function outfitReferenceAsDataUrl(outfit) {
  const references = await Promise.all(outfit.pieces
    .map(piece => {
      const item = window.YiXu.getItems().find(candidate => candidate.id === piece.id);
      const category = canonicalCategory(item?.category || piece.category);
      return item?.image_path || fallbackGarmentImages[category] || null;
    })
    .filter(Boolean)
    .slice(0, 4)
    .map(async imagePath => createImageBitmap(await (await fetch(assetUrl(imagePath))).blob())));
  if (!references.length) throw Error('当前搭配缺少可用衣物图片');
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 1024;
  const context = canvas.getContext('2d'); context.fillStyle = '#f6f4f0'; context.fillRect(0, 0, canvas.width, canvas.height);
  const cells = [[28, 28], [526, 28], [28, 526], [526, 526]];
  references.forEach((bitmap, index) => {
    const [x, y] = cells[index]; const scale = Math.min(440 / bitmap.width, 440 / bitmap.height); const width = bitmap.width * scale; const height = bitmap.height * scale;
    context.fillStyle = '#ffffff'; context.fillRect(x, y, 470, 470); context.drawImage(bitmap, x + (470 - width) / 2, y + (470 - height) / 2, width, height); bitmap.close();
  });
  return canvas.toDataURL('image/png');
}
function canonicalCategory(category) {
  return ({ '上衣': 'top', '下装': 'bottom', '外套': 'outerwear', '连衣裙': 'dress', top: 'top', bottom: 'bottom', outerwear: 'outerwear', outer: 'outerwear', dress: 'dress' })[category] || category;
}
function mainTryOnPiece(outfit) {
  const ranked = ['dress', 'outerwear', 'outer', 'top', 'bottom'];
  return ranked.map(category => outfit.pieces.find(piece => canonicalCategory(piece.category) === canonicalCategory(category))).find(Boolean) || null;
}
const fallbackGarmentImages = { top: '/assets/demo/demo-top-shirt.png', outerwear: '/assets/demo/demo-outer.png', outer: '/assets/demo/demo-outer.png', dress: '/assets/demo/demo-dress-floral.png', bottom: '/assets/demo/demo-bottom-black.png' };
async function requestTryOn(force = false) {
  const button = document.querySelector('#generate-tryon');
  const setStatus = message => { document.querySelector('.tryon-quick-status').textContent = message; };
  const personFile = null; const outfit = recommendations[current];
  if (!outfit) { setStatus('请先生成一套完整搭配。'); return; }
  const piece = mainTryOnPiece(outfit); const item = piece && window.YiXu.getItems().find(candidate => candidate.id === piece.id);
  const canonicalPieceCategory = canonicalCategory(item?.category || piece?.category);
  const garmentPath = item?.image_path || fallbackGarmentImages[canonicalPieceCategory];
  if (!garmentPath) { setStatus('当前搭配没有可用于试穿的上装、外套、下装或连衣裙。'); return; }
  const usesFallbackGarment = !item?.image_path;
  button.disabled = true; button.textContent = 'Qwen-Image 正在生成…'; setStatus(`${force ? '正在重新生成' : '正在生成'}「${item.name}」上身效果，通常需要几十秒…`);
  try {
    const personImage = personFile ? await fileAsDataUrl(personFile) : await imagePathAsDataUrl('/assets/demo/look-001.png');
    const garmentImage = await outfitReferenceAsDataUrl(outfit);
    const garmentNames = outfit.pieces.map(currentPiece => currentPiece.name).join('、');
    const avatarProfile = window.YiXu.getAvatarProfile?.();
    const response = await fetch('/api/try-on', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ personImage, garmentImage, category: canonicalPieceCategory, garmentName: garmentNames, fullOutfit: true, force, avatarProfile, hasUploadedPerson: Boolean(personFile) }) });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || '试穿请求失败');
    if (result.mode === 'not-configured') throw Error(result.error);
    saveTryOnImage(outfit, result.imageUrl);
    if(recommendations[current]!==outfit){setStatus('所选方案试穿图已生成。');return;}
    const image = document.querySelector('#look-image'); const preview = document.querySelector('#outfit-preview'); const sheet = document.querySelector('#look-sheet');
    sheet.hidden = true; preview.hidden = true; image.src = result.imageUrl; image.hidden = false;
    document.querySelector('#view-controls').hidden = true;
    document.querySelector('.image-caption').textContent = '已生成 AI 上身效果';

    setStatus(usesFallbackGarment ? '当前衣物没有原图，使用了同类别演示衣物图。' : '');
  } catch (error) { setStatus(`生成失败：${error.message || '请检查本地服务和百炼配置'}`); }
  finally { button.disabled = false; button.textContent = '用 Qwen-Image 生成上身效果'; }
}
document.querySelector('#generate-tryon').onclick = () => requestTryOn(false);
generate();
refreshWeatherAndGenerate();
window.setInterval(() => { if (document.visibilityState === 'visible') refreshWeatherAndGenerate(); }, 15 * 60 * 1000);

tryOnAction.hidden=true;document.querySelector('#ai-explain').hidden=true;
