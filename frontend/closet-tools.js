import {store as localStorage} from './guest.js';
import {studioAssets} from './journal.js';

const api=window.YiXu, $=s=>document.querySelector(s);
const bar=$('#closet .toolbar'),category=$('#filter'),snapshot=$('#snapshot-select');
category.parentElement.className='cc-category';
snapshot.parentElement.className='cc-fit';
category.parentElement.insertAdjacentHTML('afterend',`
  <div class="cc-search"><input type="search" id="cc-query" aria-label="搜索单品 / 颜色 / 材质 / 场景" placeholder="搜索单品 / 颜色 / 材质 / 场景">
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg></div>
  <button id="cc-open" aria-expanded="false" aria-controls="cc-panel">筛选<span></span></button>`);
snapshot.parentElement.insertAdjacentHTML('afterend','<label class="cc-size">鞋码<input type="text" inputmode="decimal" maxlength="8" id="cc-shoe" placeholder="选填" title="本机保存，仅供参考"></label>');
bar.insertAdjacentHTML('afterend',`
  <div id="cc-panel" hidden><div id="cc-groups"></div>
  <div class="cc-actions"><button id="cc-reset">重置</button><button id="cc-apply">应用筛选</button></div></div>
  <div id="cc-summary"><span id="cc-total" aria-live="polite"></span><div id="cc-tags"></div></div>`);
$('#grid').insertAdjacentHTML('beforebegin','<p id="cc-empty" hidden>没有符合条件的单品，试试放宽筛选条件。</p>');
$('#closet .stats').innerHTML='<div><b id="count"></b>件资产</div><div title="可穿且未判定为不合身，鞋履和配饰免围度判定"><b id="ready"></b>件可调用</div><div><b id="fit-summary"></b>估值</div>';
const query=$('#cc-query'),panel=$('#cc-panel'),open=$('#cc-open'),shoe=$('#cc-shoe');
shoe.value=localStorage.getItem('yixu-closet-shoe')||'';
shoe.oninput=()=>localStorage.setItem('yixu-closet-shoe',shoe.value);
const groups={fit:'合身 / 调用状态',health:'资产健康状态',kind:'品类',season:'季节',color:'颜色',material:'材质',scene:'场景'};
const fixed={fit:['合身可搭','不合身/受限','鞋履/配饰（免体型判定）'],health:['主力回本','吃灰刺客 / 闲置','无记录'],kind:['上装','下装','外套','连衣裙','鞋履','配饰'],season:['冬季','春季','夏季','秋季']};
const aliases={office:'通勤',casual:'日常',weekend:'出游',date:'约会',formal:'晚宴',sport:'运动',blue:'蓝色',black:'黑色',white:'白色',red:'红色',green:'绿色',gray:'灰色',grey:'灰色',brown:'棕色',pink:'粉色',beige:'米色',cotton:'棉',wool:'羊毛',denim:'牛仔'};
const list=(...values)=>[...new Set(values.flat().filter(x=>typeof x==='string'&&x.trim()).map(x=>aliases[x.toLowerCase()]||x.trim()))];
const norm=s=>s.toLowerCase().replace(/([红黄绿蓝黑白灰紫粉橙棕米咖])色/g,'$1').replace(/\s+/g,'');
let rows=[],active=new Map(),draft,simulated=false;
function describe(r,avg,tile){
  const i=r.item,a=i.ai_tags||{},weather={...a.weather,...i.weather};
  const exempt=['shoes','bag','accessory'].includes(i.category);
  const fields={
    fit:[r.ready?fixed.fit[0]:fixed.fit[1],...(exempt?[fixed.fit[2]]:[])],
    health:!r.n?['无记录']:r.idle?['吃灰刺客 / 闲置']:r.cpw==null?[]:r.n>5&&r.cpw<=avg?['主力回本']:r.n<=5&&r.cpw>avg?['吃灰刺客 / 闲置']:[],
    kind:[({top:'上装',bag:'配饰',accessory:'配饰'})[i.category]||api.labels[i.category]||i.category],
    season:r.seasons.map(s=>s+'季'),color:list(a.colors,i.colors,i.color),material:list(a.material,i.material,i.materials),scene:list(a.occasions,i.occasions,i.scenes)
  };
  const text=norm([i.name,api.labels[i.category],...Object.values(fields).flat(),a.styles,i.styles,a.silhouette,a.tags,i.tags,a.colors,i.colors,i.occasions,a.occasions,
    weather.windproof?'防风':'',weather.breathable?'透气':'',weather.sun_protection?'防晒':'',weather.rain_ready?'雨天 防雨':'',tile?.textContent].join(' '));
  const card=tile.querySelector('.card');
  card.querySelector('.pending-price')?.remove();
  if(r.pendingPrice){
    const badge=document.createElement('small');
    badge.className='pending-price';
    badge.textContent='待补全价格';
    badge.style.cssText='display:block;color:#874223;font-size:12px;margin-top:5px';
    card.append(badge);
  }
  return {r,fields,text,tile};
}
function button(label,fn){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;
}
function draw(){
  const words=query.value.trim().split(/\s+/).map(norm);
  const shown=rows.filter(({r,fields,text,tile})=>{
    const match=(category.value==='all'||category.value===r.item.category)&&words.every(w=>text.includes(w))&&
      [...active].every(([key,set])=>fields[key].some(v=>set.has(v)));
    tile.hidden=!match;
    return match;
  });
  $('#count').textContent=shown.length;
  $('#ready').textContent=shown.filter(x=>x.r.ready).length;
  const valued=shown.filter(x=>x.r.price!=null);
  $('#fit-summary').textContent=shown.length&&!valued.length?'—':'¥'+valued.reduce((n,x)=>n+x.r.price,0).toLocaleString('zh-CN',{maximumFractionDigits:2});
  $('#cc-total').textContent='当前显示 '+shown.length+' / '+rows.length+' 件'+(simulated?' · 含演示':'')+(valued.length<shown.length?' · '+(shown.length-valued.length)+' 件未计价':'');
  $('#cc-empty').hidden=!!shown.length;
  const tags=$('#cc-tags');tags.replaceChildren();
  const chip=(name,remove)=>tags.append(button(name+' ×',()=>{remove();draw()}));
  if(category.value!=='all')chip(category.selectedOptions[0].text,()=>category.value='all');
  if(query.value.trim())chip(query.value.trim(),()=>query.value='');
  let count=0;
  for(const [key,set] of active)for(const value of set){
    count++;chip(value,()=>{set.delete(value);if(!set.size)active.delete(key)});
  }
  if(tags.children.length)tags.append(button('清除',()=>{active.clear();category.value='all';query.value='';draw()}));
  open.firstElementChild.textContent=count?'('+count+')':'';
}
function build(){
  const container=$('#cc-groups');container.replaceChildren();
  for(const [key,title] of Object.entries(groups)){
    const values=fixed[key]||[...new Set(rows.flatMap(x=>x.fields[key]))];
    const field=document.createElement('fieldset'),legend=document.createElement('legend');
    legend.textContent=title;field.append(legend);
    if(key==='health'){
      const small=document.createElement('small');
      small.textContent='主力：穿超 5 次且单次成本不高于平均值。闲置：超 30 天未穿，或穿不超过 5 次且单次成本高于平均值。';
      field.append(small);
    }
    const set=draft.get(key)||new Set();
    const sync=()=>field.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i?set.has(values[i-1]):!set.size)));
    for(const v of [null,...values])field.append(button(v||'全部',()=>{
      if(!v)set.clear();else if(set.has(v))set.delete(v);else set.add(v);
      if(set.size)draft.set(key,set);else draft.delete(key);sync();
    }));
    sync();container.append(field);
  }
}
function toggle(show){
  panel.hidden=!show;open.setAttribute('aria-expanded',String(show));
  if(show){draft=structuredClone(active);build();panel.scrollTop=0}
}
open.onclick=()=>toggle(panel.hidden);
$('#cc-reset').onclick=()=>{draft.clear();build()};
$('#cc-apply').onclick=()=>{active=draft;toggle(false);draw();open.focus()};
document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!open.contains(e.target))toggle(false)});
document.addEventListener('keydown',e=>{if(!panel.hidden&&e.key==='Escape'){toggle(false);open.focus()}});
query.oninput=category.onchange=draw;
export function updateCloset(){
  const data=studioAssets(),assets=[...data.assets.values()];
  simulated=data.simulated;
  const priced=assets.filter(r=>r.cpw!=null),avg=priced.reduce((n,r)=>n+r.cpw,0)/(priced.length||1);
  const tiles=$('#grid').children;
  rows=assets.map((r,i)=>describe(r,avg,tiles[i]));
  toggle(false);draw();
}
document.querySelector('nav').addEventListener('click',e=>{if(e.target.closest('[data-tab="closet"]'))updateCloset()});

const style=document.createElement('style');style.textContent=`#closet{position:relative}
#closet [hidden]{display:none!important}
#closet .toolbar{display:grid;grid-template-columns:auto minmax(210px,1fr) auto minmax(200px,1.2fr) auto auto;align-items:center;gap:12px}
#closet .toolbar label{display:flex;align-items:center;gap:7px;min-width:0;white-space:nowrap;font-size:13px}
#closet .toolbar button,#cc-panel button,#cc-tags button{white-space:nowrap;width:auto;grid-column:auto;font-size:13px;line-height:1.4;padding:11px 14px}
#closet .toolbar input,#closet .toolbar select{height:42px;min-width:0;border:1px solid #ebd6c8;background:#fffdfa;border-radius:13px;font-size:13px;padding:0 11px;text-overflow:ellipsis;color:#593c30}
#closet .toolbar select{flex:1}
#closet .toolbar #filter{width:111px}
#closet .toolbar #cc-shoe{width:62px}
.cc-search{position:relative;min-width:0}
#closet .toolbar #cc-query{width:100%;padding-right:34px}
.cc-search svg{position:absolute;right:12px;top:50%;transform:translateY(-50%);color:#995039;pointer-events:none}
#closet #cc-open,#cc-panel #cc-reset{background:#f8e9df;color:#983f27}
#cc-open span:not(:empty){margin-left:3px;font-weight:700}
#cc-panel{position:absolute;left:50%;transform:translateX(-50%);margin-top:6px;background:#fffdfa;border:1px solid #efdacc;box-shadow:0 18px 54px #4e261b21;z-index:30;border-radius:18px;width:min(100%,620px);max-height:min(62vh,570px);overflow:auto;overscroll-behavior:contain}
#cc-groups{padding:17px 20px 0}
#cc-panel fieldset{min-width:0;margin:0 0 12px;padding:0;border:none;display:block}
#cc-panel legend{font-weight:650;font-size:14px;color:#593828;margin-bottom:5px}
#cc-panel small{display:block;font-size:11px;color:#866659;margin:2px 0 6px}
#cc-panel button[aria-pressed],#cc-tags button{font-size:12px;background:#f8eee7;color:#81432d;padding:6px 10px;border-radius:20px;margin:3px 5px 2px 0;max-width:100%;overflow:hidden;text-overflow:ellipsis}
#cc-panel button[aria-pressed=true]{background:#a64b30;color:white}
.cc-actions{display:flex;gap:10px;justify-content:flex-end;position:sticky;bottom:0;padding:12px 18px;background:#fffdfa;border-top:1px solid #f2e2d9}
#cc-summary{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:#87503b;margin-top:14px}
#cc-tags{min-width:0;max-width:100%;display:flex;flex-wrap:wrap}
#cc-empty{text-align:center;padding:40px 0;color:#836354}
#closet .stats b{white-space:nowrap}
@media(max-width:1240px){
#closet .toolbar{grid-template-columns:auto 1fr auto;gap:10px}
#closet .cc-fit{grid-column:1/2;max-width:310px}
#closet .cc-category{max-width:200px}
#closet .cc-size{justify-self:end}
}
@media(max-width:840px){
#closet .toolbar{grid-template-columns:minmax(0,1fr) auto;gap:9px}
#closet .cc-category{grid-row:1;max-width:none}
#closet .cc-search{grid-row:2;grid-column:1}
#closet #cc-open{grid-row:2;grid-column:2}
#closet .cc-fit{grid-row:3;grid-column:1;max-width:none}
#closet .cc-size{grid-row:3;grid-column:2}
#closet .toolbar label{font-size:12px;gap:5px}
#closet .toolbar input,#closet .toolbar select{font-size:12px;padding:0 6px}
#closet .toolbar button{padding:10px 8px}
#closet .toolbar #cc-shoe{width:50px}
#closet .stats b{font-size:clamp(14px,4.2vw,20px)}
#cc-panel{position:fixed;top:12vh;width:94vw;max-height:76vh;z-index:100}
}`; document.head.append(style);
