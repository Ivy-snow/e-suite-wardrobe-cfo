import {store as localStorage} from './guest.js';
import { analyze, seasons, wearStats, sameWear, mergeDiary } from './insights.js';
import { recommendOutfits, outfitCompatibility } from '../packages/domain/recommend.js';

import {controls, diaryChanged, syncOnOpen} from './diary-sync.js';
const api = window.YiXu;
api.diaryChanged=diaryChanged;
const $ = s=>document.querySelector(s);
const scenes = ['日常','通勤','约会','出游','晚宴'];
const pad = x=>String(x).padStart(2,'0');
const iso = d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const today = ()=>iso(new Date());
const byId = id=>api.getItems().find(i=>i.id===id);
const key = 'yixu-wear-v1';
function read(k) {
  try { const data=JSON.parse(localStorage.getItem(k)); return Array.isArray(data)?data:[]; } catch { return []; }
}
function write(k,data) {
  try { localStorage.setItem(k,JSON.stringify(data)); diaryChanged(); return true; }
  catch { alert('浏览器空间不足或存储不可用，未能保存。请先备份记录。'); return false; }
}
const node = (tag,text='',cls='')=>{
  const el=document.createElement(tag); el.className=cls; el.textContent=text; return el;
};
function btn(text,action,cls='light') {
  const b=node('button',text,cls); b.type='button'; b.onclick=action; return b;
}
function box(...children) {const el=node('div','','jbox'); el.append(...children); return el;}
function row(...children) {const el=node('div','','jrow'); el.append(...children); return el;}
function grid(...children) {const el=node('div','','jgrid'); el.append(...children); return el;}
function pic(item) {
  if(!item?.image_path) return node('span',api.labels[item?.category]||'无图','jpic');
  const img=node('img','','jpic'); img.alt=item.name; img.src=api.displayImageUrl(item.image_path); return img;
}
function strip(pieces) {
  const el=node('div','','jstrip');
  for(const p of pieces) {
    const fig=node('figure'); fig.append(pic(byId(p.id)||p),node('figcaption',p.name)); el.append(fig);
  }
  return el;
}
function dialog(title) {
  const el=node('dialog','','journal jdialog'); el.setAttribute('aria-label',title);
  document.body.append(el);
  el.append(row(node('h2',title),btn('关闭',()=>el.close())));
  el.onclose=()=>el.remove();
  el.showModal(); return el;
}
function sellButton(i,label='资产变现'){
  return btn(label,()=>resale([i]),'resale-open');
}

function resale(items){
  if(!items.length)return;
  const batch=items.length>1;
  const dlg=dialog(batch?'转卖清单 · '+items.length+' 件':'资产变现');
  dlg.classList.add('resale-dialog');
  const real=read(key).filter(e=>!e.sample&&e.date<=today());
  const {counts}=wearStats(real);
  const {assets}=studioAssets();
  const list=node('div','','resale-items');
  const summary=node('strong'),status=node('small');
  status.setAttribute('role','status');
  const fields=[];
  const total=()=>{
    const priced=fields.filter(x=>x.ask.value!==''&&x.ask.checkValidity());
    summary.textContent='挂价合计 '+cash(priced.reduce((s,x)=>s+Number(x.ask.value),0))+' · '+priced.length+'/'+items.length+' 件已定价';
    status.textContent='';
  };
  dlg.append(node('p','仅生成草稿，不会发布或修改衣柜。穿着次数只统计手动记录，建议价按买价的 40%–60% 测算，请结合成色核对。关闭后不保留编辑。'),list);
  const output=()=>fields.map(x=>x.copy.value.trim()).join('\n\n────────────\n\n');
  async function copyText(text){
    try{await navigator.clipboard.writeText(text);}
    catch{
      const t=node('textarea');t.value=text;t.style.cssText='position:fixed;left:0;top:0;opacity:0';dlg.append(t);t.select();
      let ok=false;
      try{ok=document.execCommand('copy');}catch{}finally{t.remove();}
      if(!ok){status.textContent='浏览器不允许复制，请手动选择文案或下载清单。';return;}
    }
    status.textContent='已复制';
  }
  for(const i of items){
    const r=assets.get(i.id),n=counts.get(i.id);
    const article=node('article','','resale-item'),form=node('div','','resale-fields');
    const heading=row(pic(i),node('strong',i.name),node('small',n?'手动记录 '+n+' 次':'暂无手动记录'));
    const field=(label,value,kind='text')=>{
      const wrapper=node('label',label),input=node('input');
      input.type=kind;input.value=value??'';input.placeholder='待补充';
      if(kind==='number'){input.min=0;input.max=9999999;input.step='0.01';}
      wrapper.append(input);form.append(wrapper);return input;
    };
    const brand=field('品牌',i.brand||i.ai_tags?.brand);
    const size=field('尺码',i.size||i.ai_tags?.size);
    const worn=field('穿着次数',n,'number');worn.step='1';
    const price=field('买入价（元）',missingPrice(i)?null:i.price,'number');
    const ask=field('挂价（元）',null,'number');ask.min='0.01';
    const copy=node('textarea');copy.rows=4;copy.setAttribute('aria-label',i.name+'转卖文案');
    fields.push({ask,copy});
    const basis=()=>price.value!==''&&price.checkValidity()?Number(price.value):r?.price;
    const hint=node('small'),discounts=row(),refresh=btn('更新文案',()=>generate(),'light');
    let edited=false,rate=0.5;
    function generate(){
      const txt=(input,unit='')=>input.value.trim()&&input.checkValidity()?input.value.trim()+unit:'待确认';
      const wears=worn.value!==''&&worn.checkValidity()?'穿了 '+worn.value+' 次':'穿着次数待确认';
      const paid=price.value!==''&&price.checkValidity()?cash(Number(price.value)):'待确认';
      const listing=ask.value!==''&&ask.checkValidity()?cash(Number(ask.value)):'待定';
      copy.value=i.name+'｜品牌：'+txt(brand)+' · 尺码：'+txt(size)+'\n买入价：'+paid+'，'+wears+'。衣橱 CFO 建议出清，转给更需要它的人。\n挂价：'+listing+'。成色与瑕疵：待补充。';
      edited=false;refresh.hidden=true;
    }
    function update(){
      if(!edited)generate();else {refresh.hidden=false;refresh.textContent='按新信息重写文案';}
      total();
    }
    function recalc(){
      const base=basis();
      if(rate)ask.value=base>0?Number((base*rate).toFixed(2)):'';
      hint.textContent=base>0?((price.value===''||!price.checkValidity())?'按暂估价 '+cash(base)+' 试算，买入价待确认':'按买入价测算')+' · 建议挂价 '+cash(base*.4)+'–'+cash(base*.6):'请补充买入价，或直接填写挂价';
      for(const b of discounts.querySelectorAll('button'))b.setAttribute('aria-pressed',String(Number(b.dataset.rate)===rate));
      update();
    }
    for(const v of [4,5,6]){
      const b=btn(v+' 折',()=>{rate=v/10;recalc()});b.dataset.rate=v/10;discounts.append(b);
    }
    price.oninput=()=>{recalc()};
    ask.oninput=()=>{rate=null;discounts.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed','false'));update()};
    for(const input of [size,brand,worn])input.oninput=update;
    copy.oninput=()=>{edited=true;status.textContent='';};
    const actions=row(refresh,btn('复制文案',()=>copyText(copy.value)));
    article.append(heading,form,discounts,hint,copy,actions);
    list.append(article);recalc();
  }
  const download=btn('下载清单',()=>{
    const url=URL.createObjectURL(new Blob(['\ufeff'+output()],{type:'text/plain;charset=utf-8'}));
    const a=node('a');a.href=url;a.download='衣序-转卖清单-'+today()+'.txt';dlg.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
    status.textContent='已生成清单';
  },'');
  const footer=row(summary,status);
  if(batch)footer.append(btn('复制全部',()=>copyText(output())));
  footer.append(download);dlg.append(footer);
}

const resaleEditor=$('#editor');
new MutationObserver(()=>{
  if(!resaleEditor.open)return;
  resaleEditor.querySelector('.resale-open')?.remove();
  const item=byId($('#item-form').elements.id.value);
  if(item)$('#item-form footer').before(sellButton(item));
}).observe(resaleEditor,{attributes:true,attributeFilter:['open']});

function select(values) {
  const el=node('select');
  for(const value of values) el.add(new Option(value,value));
  return el;
}
function metrics(values) {
  const el=node('div','','jmetrics');
  for(const [label,value] of values) el.append(box(node('small',label),node('b',value)));
  return el;
}
const savedKey='yixu-saved-looks';
const recKey='yixu-recommended-v1';
let previous='';
export function logRecommendations(looks,scene,source) {
  const signatures=looks.map(o=>o.pieces.map(p=>p.id).sort());
  const signature=JSON.stringify([today(),scene,source,signatures]);
  if(!looks.length || signature===previous) return;
  previous=signature;
  try {
    const map=new Map(read(recKey));
    for(const ids of signatures) for(const id of ids) map.set(id,(map.get(id)||0)+1);
    localStorage.setItem(recKey,JSON.stringify([...map]));
  } catch { /* Recommendation history is optional. */ }
}

api.remix = id=>{
  const item=byId(id);
  if(!item) return;
  const modal=dialog('一衣多穿');
  const temp=node('input'); temp.type='number';temp.min=-30;temp.max=50;temp.required=true;
  const w={...item.ai_tags?.weather,...item.weather};
  const defaults={春:16,夏:28,秋:18,冬:8};
  temp.value=Number.isFinite(w.min_temp)&&Number.isFinite(w.max_temp)?Math.round((w.min_temp+w.max_temp)/2):defaults[seasons(item)[0]]??(item.category==='outerwear'?12:20);
  const label=node('label','搭配温度 °C'); label.append(temp);
  const result=grid();
  modal.append(row(pic(item),node('strong',item.name),label,btn('重新搭配',()=>run(),'')),node('p','独立试搭 · 可调整温度，不改变今日推荐。'),result);
  let offset=0;
  function run() {
    if(!temp.reportValidity()) return;
    const seen=new Set(), shown=[];
    result.replaceChildren();
    for(const sceneName of scenes) {
      const {outfits}=recommendOutfits({items:api.getItems(),snapshot:api.getSnapshot(),sceneName,degrees:Number(temp.value),lockedId:id});
      const card=box(node('strong',sceneName)); result.append(card);
      if(!outfits.length) { card.append(node('p','当前温度下没有合适的组合，请调整温度或补齐衣鞋。')); continue; }
      const sig=o=>JSON.stringify(o.pieces.map(p=>p.id).sort());
      const pool=outfits.filter(o=>!seen.has(sig(o)));
      const options=pool.length?pool:outfits;
      const look=options[offset%options.length];
      seen.add(sig(look)); shown.push(look);
      const save=btn('收藏',()=>{
        const saved=read(savedKey);
        if(!saved.some(x=>x.outfit?.pieces && sig(x.outfit)===sig(look))) {
          saved.push({outfit:look,sceneName,degrees:Number(temp.value),created_at:new Date().toISOString()});
          if(!write(savedKey,saved)) return;
        }
        save.textContent='已收藏'; refresh();
      });
      card.append(node('h3',look.title),strip(look.pieces),row(save,btn('今天穿这套',()=>recordWear(look,sceneName),'')));
    }
    offset++; logRecommendations(shown,'五种场合','remix');
  }
  temp.oninput=()=>{offset=0;}; run();
};

api.diary = () => read(key);
api.mergeDiary = incoming => mergeDiary(read(key),incoming,today());
api.restoreDiary = data => {
  if(!write(key,data)) throw Error('穿搭记录保存失败');
  refresh();
};
let focus=today();
export function openPage(tab) {
  if(tab==='calendar') calendar();
  if(tab==='report') report();
}
function refresh() { openPage($('nav .active')?.dataset.tab); }
syncOnOpen(refresh);
const piecesOf = items=>items.map(({id,name})=>({id,name}));
export function recordWear(outfit,scene) {
  editWear({date:today(),scene,pieces:piecesOf(outfit.pieces)});
}
export function composeWear(scene){
  focus=today();
  $('nav [data-tab="calendar"]').click();
  $('#calendar').scrollIntoView({block:'start'});
  editWear({date:focus,scene,pieces:[]},'自我搭配');
}
function editWear(entry,title) {
  const modal=dialog(title||(entry.id?'编辑穿搭':'记录穿搭'));
  const date=node('input');date.type='date';date.required=true;date.value=entry.date;date.max=today();date.min='1900-01-01';
  const scene=select(scenes);scene.value=scenes.includes(entry.scene)?entry.scene:scenes[0];
  const note=node('input');note.placeholder='备注，例如毕业答辩';note.maxLength=120;note.value=entry.note||'';
  const search=node('input');search.placeholder='搜索单品';
  const choices=node('div','','jchoices');
  const chosen=new Map(entry.pieces.map(p=>[p.id,p]));
  const selection=row();
  const saved=read(savedKey).filter(x=>x.outfit?.pieces?.length && x.outfit.pieces.every(p=>byId(p.id)));
  const preset=select(['从收藏带入整套',...saved.map((x,i)=>(i+1)+' · '+x.outfit.pieces.map(p=>p.name).join(' / '))]);
  preset.hidden=!saved.length;
  preset.onchange=()=>{
    const record=saved[preset.selectedIndex-1]; if(!record)return;
    chosen.clear();record.outfit.pieces.forEach(p=>chosen.set(p.id,p));
    if(scenes.includes(record.sceneName))scene.value=record.sceneName;
    draw();
  };
  function toggle(item) {
    if(chosen.has(item.id))chosen.delete(item.id);else chosen.set(item.id,item);
    draw();
  }
  function draw() {
    selection.replaceChildren(node('small','已选 '+chosen.size+' 件'));
    for(const p of chosen.values())selection.append(btn(p.name+' ×',()=>toggle(p)));
    choices.replaceChildren();
    for(const i of api.getItems().filter(i=>(i.name+api.labels[i.category]).includes(search.value.trim()))) {
      const b=btn('',()=>toggle(i)); b.append(pic(i),node('span',i.name));b.setAttribute('aria-pressed',chosen.has(i.id));choices.append(b);
    }
  }
  search.oninput=draw;draw();
  const status=node('small','','jerror');
  const occasion=node('input');
  function save(again) {
    if(!date.reportValidity())return;
    if(!chosen.size){status.textContent='请至少选一件衣物';return;}
    const memo=[occasion.value.trim(),note.value.trim()].filter(Boolean).join(' · ');
    if(memo.length>120){status.textContent='二级场景和备注合计请控制在 120 字以内';return;}
    const next={id:entry.id||Date.now()+'-'+Math.random(),date:date.value,scene:scene.value,note:memo,pieces:piecesOf([...chosen.values()])};
    const entries=read(key).filter(e=>e.id!==entry.id);
    if(entries.some(e=>sameWear(e,next))){status.textContent='这天已记录相同场合和搭配。';return;}
    if(!write(key,[next,...entries]))return;
    focus=next.date;refresh();
    if(again){
      const d=new Date(focus+'T12:00:00');d.setDate(d.getDate()-1);
      date.value=iso(d);note.value='';status.textContent='已保存 '+focus+'，可继续补录前一天。';
    }else{
      modal.close();
      const toast=node('div','已记录 '+focus+' · 可在穿搭日历查看','jtoast');
      const target=document.querySelector('dialog[open].journal')||document.body;
      target.append(toast);setTimeout(()=>toast.remove(),3000);
    }
  }
  const actions=row(btn('保存记录',()=>save(false),''));
  if(!entry.id) actions.append(btn('保存并补录前一天',()=>save(true)));
  modal.append(row(date,scene));
  if(title==='自我搭配'){
    const hint=node('small');
    occasion.placeholder='二级场景，例如见导师、面试、朋友聚餐';
    occasion.maxLength=48;
    occasion.style.flex='1 1 220px';
    hint.setAttribute('role','status');
    let revision=0;
    modal.addEventListener('input',()=>revision++);
    modal.addEventListener('click',e=>{if(choices.contains(e.target)||selection.contains(e.target))revision++;},true);
    const pick=btn('AI 帮我挑选',async()=>{
      const detail=occasion.value.trim(),version=revision;
      if(!detail){occasion.focus();hint.textContent='请填写具体场景';return;}
      const degrees=Number($('#degrees').value);
      const sceneName=/导师|答辩|面试|客户|会议|汇报/.test(detail)?'通勤':/徒步|郊游|爬山/.test(detail)?'出游':scene.value;
      pick.disabled=true;hint.textContent='正在挑选衣柜里的单品…';
      try{
        const looks=recommendOutfits({items:api.getItems(),snapshot:api.getSnapshot(),sceneName,degrees}).outfits.slice(0,3);
        if(!looks.length){hint.textContent='当前温度下没有完整组合，请手动挑选。';return;}
        const outfits=looks.map((o,k)=>({id:'look-'+k,pieces:o.pieces.map(p=>({name:p.name,category:api.labels[p.category],colors:p.colors,styles:p.styles}))}));
        let index=0,message='AI 暂不可用，已按本地场景规则选衣';
        try{
          const res=await fetch('/api/ai/outfit-ranking',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(18000),
            body:JSON.stringify({sceneName:scene.value,degrees,outfits,style:'具体场景为'+detail+'，请优先考虑场合得体程度、舒适度与气温。'})});
          const data=await res.json();
          const best=data.ranking?.filter(r=>outfits.some(o=>o.id===r.id)&&Number.isFinite(Number(r.score))).sort((a,b)=>b.score-a.score)[0];
          if(res.ok&&data.mode!=='offline'&&best){index=outfits.findIndex(o=>o.id===best.id);message='AI 推荐 · '+(best.reason||detail);}
        }catch{}
        if(!modal.open||revision!==version){hint.textContent='选项已更改，已保留你的修改。';return;}
        chosen.clear();looks[index].pieces.forEach(p=>chosen.set(p.id,p));
        preset.selectedIndex=0;draw();hint.textContent=message+' · 可手动调整';
      }catch{hint.textContent='暂时无法选衣，请手动挑选或重试。';}
      finally{pick.disabled=false;}
    },'');
    modal.append(row(occasion,pick),hint);
  }
  modal.append(note,preset,selection,search,choices,status,actions);
}


function calendar() {
  const root=$('#calendar');
  const entries=combined();
  const month=focus.slice(0,7);
  const monthEntries=entries.filter(e=>e.date.startsWith(month));
  const current=entries.filter(e=>e.date===focus);
  const [y,m]=month.split('-').map(Number);
  const jump=n=>{focus=iso(new Date(y,m-1+n,1));calendar();};
  const add=btn('＋ 新增穿搭记录',()=>editWear({date:focus,pieces:[]}),'');
  const next=btn('下月',()=>jump(1));next.disabled=month>=today().slice(0,7);
  const picker=node('input');picker.type='month';picker.value=month;picker.max=today().slice(0,7);picker.min='1900-01';
  picker.onchange=()=>{if(picker.value&&picker.reportValidity()){focus=picker.value+'-01';calendar();}};
  const days=node('div','','jdays');
  for(const c of '一二三四五六日')days.append(node('small',c));
  for(let i=0;i<(new Date(y,m-1,1).getDay()+6)%7;i++)days.append(node('span'));
  for(let n=1;n<=new Date(y,m,0).getDate();n++){
    const date=month+'-'+pad(n), records=monthEntries.filter(e=>e.date===date);
    const b=btn(n,()=>{focus=date;calendar();},date===focus?'selected':'light');
    b.dataset.date=date;b.disabled=date>today();
    if(records.length)b.append(node('small',records[0].sample?'演示':records.length+' 套'));
    else if(date===today())b.append(node('small','今天'));
    days.append(b);
  }
  const detail=box(row(node('strong',focus),add));
  if(!current.length)detail.append(node('p','这天还没有穿搭。选中日期后，可以从衣柜或收藏里补录。'));
  for(const e of current){
    if(e.sample){
      detail.append(node('h3',e.scene+' · 演示穿搭'),strip(e.pieces),btn('按这套补录',()=>editWear({date:e.date,scene:e.scene,pieces:e.pieces})));
      continue;
    }
    detail.append(node('h3',e.scene+'　'+e.note),strip(e.pieces),row(
      btn('编辑',()=>editWear(e)),btn('复制到其他日期',()=>editWear({...e,id:null,date:today()})),
      btn('删除',()=>{if(confirm('删除这条穿搭记录？')&&write(key,read(key).filter(x=>x.id!==e.id)))calendar();})
    ));
  }
  const ranks=wearStats(monthEntries).counts;
  const summary=box(node('h3','本月常穿'));
  for(const [id,count] of [...ranks].sort((a,b)=>b[1]-a[1]).slice(0,5)) {
    const item=byId(id)||monthEntries.flatMap(x=>x.pieces).find(x=>x.id===id);
    summary.append(line(item,count+' 次'));
  }
  if(!ranks.size)summary.append(node('p','补录穿搭后显示本月排名。'));
  const prev=btn('上月',()=>jump(-1));prev.disabled=month<='1900-01';
  root.replaceChildren(node('h2','穿搭日历'),node('p','按实际穿着记录，同一天可以保存多套。可在下方管理记录与收藏的同步。'),controls(btn,row,node,refresh),
    metrics([['当月穿搭',monthEntries.length+' 套'],['记录天数',new Set(monthEntries.map(x=>x.date)).size+' 天'],['穿过单品',ranks.size+' 件'],['累计记录',entries.length+' 套']]),
    grid(box(row(prev,picker,next,btn('今天',()=>{focus=today();calendar();})),days),detail),summary);
}
function line(item,value) {
  const el=row(pic(item),node('span',item.name),node('b',value));
  el.classList.add('jline');return el;
}
function paint(name) {
  const colors={'酒红':'#792435','深绿':'#244839','浅绿':'#b5cbaa','浅蓝':'#aecce1','深灰':'#545354','炭灰':'#47444a','珊瑚':'#ec796b','橘红':'#e15833','浅棕':'#c09977','深棕':'#66402d',burgundy:'#792435','香槟':'#ecd3aa','驼':'#b58b65','深蓝':'#283f63','米':'#e9d6ba','奶':'#f5e7cf','白':'#fffdfa','灰':'#a4a2a0','黑':'#342e30','藏蓝':'#253951','蓝':'#769ebd','红':'#b94537','绿':'#748d72','黄':'#e7bc5a','橙':'#de823c','紫':'#aa88ab','粉':'#e5a7ad','卡其':'#bf9869','棕':'#885839','咖':'#925941'};
  return Object.entries(colors).find(([token])=>String(name).includes(token))?.[1]||'#cec4be';
}
function report() {
  const items=api.getItems(),root=$('#report'),entries=combined();
  const {counts,last}=wearStats(entries);
  const {ready,categories,colors,warmth,savedCount,frequency}=analyze(items,api.evaluation,read(savedKey));
  const readyIds=new Set(ready.map(i=>i.id));
  const rec=new Map(read(recKey));
  const ranked=map=>items.filter(i=>map.has(i.id)).sort((a,b)=>map.get(b.id)-map.get(a.id));
  const worn=ranked(counts);
  root.replaceChildren(row(node('h2','衣橱 CFO · 资产报告')));
  if(!items.length){root.append(node('p','先到我的衣柜添加单品。'));return;}
  const seasonal=Object.fromEntries([...'春夏秋冬'].map(k=>[k,items.filter(i=>seasons(i).includes(k)).length]));
  const rankBox=box(node('h3','单品排行榜'));
  const switcher=select(['参与推荐','穿着记录','收藏组合']);rankBox.append(switcher);
  const rankList=node('div');rankBox.append(rankList);
  switcher.onchange=()=>{
    const map=[rec,counts,frequency][switcher.selectedIndex];
    rankList.replaceChildren(node('p',['按首页前三套和一衣多穿展示的方案计次，连续相同结果去重。','含手动补录。','按不同单品组合去重，仅统计衣物齐全的收藏。'][switcher.selectedIndex]));
    for(const i of ranked(map).slice(0,5))rankList.append(line(i,map.get(i.id)+' 次'));
    if(rankList.childElementCount===1)rankList.append(node('small','暂无相关记录。'));
  };switcher.onchange();
  const low=ready.slice().sort((a,b)=>(rec.get(a.id)||0)-(rec.get(b.id)||0));
  const lowBox=box(node('h3','较少参与推荐'),node('p','可搭配单品中次数最低的 5 件 · 点击探索一衣多穿'));
  for(const i of low.slice(0,5)){
    const link=btn('',()=>api.remix(i.id),'jlink');link.append(line(i,(rec.get(i.id)||0)+' 次 ↗'));lowBox.append(link);
  }
  if(!low.length)lowBox.append(node('small','暂无可搭配的衣物。'));
  const amounts=new Map();
  const attributes=new Map();
  const overview=categoryPanel(items,amounts,attributes);
  const tips=box(node('h3','衣橱建议'));
  tips.classList.add('jtips');
  const catSummary=Object.fromEntries(categories.map(([cat,n])=>[api.labels[cat]||cat,n]));
  const topColor=colors.find(([c])=>c!=='未标注');
  const idea=low.find(i=>!counts.has(i.id))||low[0];
  const summary=(topColor?'最常标注的主色是'+topColor[0]+'，共 '+topColor[1]+' 件。':'可补充颜色标签，了解衣橱配色。')+
    '数量最多的品类是'+Object.keys(catSummary)[0]+'。'+(worn.length?'已记录穿过 '+worn.length+' 件，剩余 '+(items.length-worn.length)+' 件尚无记录。':'还没有穿着记录，可以从日历补录。')+
    (idea?'试试用「'+idea.name+'」分别搭配通勤与出游造型。':'');
  const aiText=node('p',summary);
  const ask=btn('生成 AI 衣橱建议',async()=>{
    ask.disabled=true;ask.textContent='分析中…';
    try{
      const response=await fetch('/api/ai/closet-report',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),body:JSON.stringify({品类:catSummary,主色:colors.slice(0,6),四季适穿:seasonal,保暖分布:warmth,有穿着记录件数:worn.length,收藏套数:savedCount})});
      const data=await response.json();
      if(!response.ok||data.mode==='offline'||!data.text)throw Error();
      aiText.textContent='AI 建议 · '+data.text;
    }catch{aiText.textContent='AI 暂不可用，以下为本地统计建议。'+summary;}
    finally{ask.disabled=false;ask.textContent='生成 AI 衣橱建议';}
  });
  tips.append(aiText,row(ask,node('small','仅发送汇总数据，不含照片与价格。')));
  const health=box(node('h3','衣物状态与保暖度'));
  for(const [name,n] of [['可参与搭配',readyIds.size],['清洗中',items.filter(i=>i.availability==='washing').length],['已停用',items.filter(i=>i.availability==='retired').length],['可穿但偏紧',items.filter(i=>i.availability==='available'&&!readyIds.has(i.id)).length],...warmth]){
    const p=node('progress');p.max=items.length;p.value=n;health.append(row(node('span',name),p,node('b',n+' 件')));
  }
  const tabs=row(),body=node('div'),kpiArea=node('div');
  const balance=balanceIndex(items);
  const spending=costHistory(items,entries,amounts);
  const update=()=>{
    const cards=summaryCards(items,entries,amounts,balance,spending);
    const labels=['衣橱构成','消费趋势','当季所有单品','衣橱四象限','当季闲置清单','平衡指数计算方式','本月变动明细'];
    [...cards.children].forEach((card,j)=>{
      card.tabIndex=0;card.setAttribute('role','button');card.title='查看'+labels[j];
      card.onclick=()=>jump(j);
      card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click();}};
    });
    kpiArea.replaceChildren(cards);
  };
  function jump(j){
    tabs.children[j>=1&&j<=4?1:0].click();
    let target=overview;
    if(j===5){rules.open=true;rules.lastElementChild.open=true;target=rules;}
    if(j===6){stock.open=true;target=stock;}
    if(j===1)target=body.querySelector('.cost-section');
    if(j>=2&&j<=4){
      efficiencyPage.chooseView(['当季所有','全部','当季闲置'][j-2],j===3);
      target=body.querySelector(j===3?'.quad-scatter':'.quad-details');
    }
    target.tabIndex=-1;target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  }
  update();tabs.classList.add('analysis-tabs');tabs.setAttribute('role','tablist');
  const structure=node('div');structure.append(overview,tips);
  const stock=node('details','','report-rules');
  stock.append(node('summary','本月新增与淘汰 · 本机记录'));
  const changes=read('yixu-stock-events').filter(e=>e.month===today().slice(0,7));
  if(!changes.length)stock.append(node('p','本月还没有新增或淘汰记录。'));
  for(const e of changes){
    const item=byId(e.id),kind=e.kind==='add'?'新增':'淘汰';
    stock.append(item?line(item,kind):node('p',kind+' · 已移除的单品'));
  }
  structure.append(stock);
  let efficiencyPage,decisionPage,assets;
  const pages=[['structure','衣橱构成分析'],['use','穿着效率分析'],['decision','搭配与决策分析']];
  for(const [id,label] of pages){
    const button=btn(label,()=>{
      currentAnalysis=id;
      for(const tab of tabs.children)tab.setAttribute('aria-selected',tab===button);
      if(id==='use'&&!efficiencyPage){
        efficiencyPage=efficiency(items,amounts,readyIds,entries,update,spending);
        assets=costPanel(spending,readyIds);
        efficiencyPage.append(assets);
      }
      if(id==='decision'&&!decisionPage)decisionPage=decisions(items,amounts,ready,entries,attributes);
      body.replaceChildren(id==='decision'?decisionPage:id==='use'?efficiencyPage:structure);
    },'analysis-tab');
    button.setAttribute('role','tab');tabs.append(button);
  }
  const location=reportLocation(()=>{update();efficiencyPage?.redraw();decisionPage?.redraw();assets?.refreshClimate();});
  const rules=node('details','','report-rules');
  rules.classList.add('report-guide');
  rules.append(node('summary','统计口径：日均折旧 · 当季利用率 · 品类平衡 · 成本曲线'));
  function topic(title,lines){
    const group=node('details');
    group.append(node('summary',title));
    for(const [label,text] of lines){
      const p=node('p');p.append(node('b',label),node('span',text));group.append(p);
    }
    group.ontoggle=()=>{if(group.open)for(const other of rules.querySelectorAll('details'))if(other!==group)other.open=false;};
    rules.append(group);
  }
  topic('资产折旧',[
    ['日均衣橱成本','本月至今累计摊销额 ÷ 已过天数。环比对比上月整月日均值。'],
    ['单品日摊销','买入价 ÷（折旧年限 × 365）。从买入日开始，期满停止，优先采用手动年限。'],
    ['默认年限','1 年 · T 恤、背心、袜类｜2 年 · 衬衫、针织、其他上装和鞋履｜3 年 · 下装、连衣裙等｜4 年 · 风衣、西装等外套｜5 年 · 皮衣、羽绒服、大衣和包袋。'],
    ['平均单次成本','先算每件买价 ÷ 累计穿着次数，再对有价格且穿过的单品取平均。'],
    ['近期参考','买价的 1/10，按品类限定每次金额。薄内搭 5–10 元，常规外套 30–50 元，皮衣、羽绒服和大衣 50–100 元，其他 10–30 元。'],
    ['长期参考','买价 ÷（预计使用年限 × 年均参考次数）。易耗品和鞋包每年 40 次，常规及厚外套、连衣裙 20 次，其他 30 次。达到目标次数的 75% 进入高效利用期。'],
    ['缺价处理',pricePolicy]
  ]);
  topic('季节与利用率',[
    ['当季利用率','近 90 天穿过的当季单品数 ÷ 当季单品总数。排除已停用、非当季和季节未定的单品。'],
    ['天气判断','当日最高与最低温的均值低于 10℃ 为冬，达到 22℃ 为夏。其余温度在 2–7 月算春，其他月份算秋。'],
    ['数据不足','缺最高或最低温时用当前气温，天气不可用时按城市分区估算。单品季节优先采用衣物标注。']
  ]);
  topic('品类平衡与推荐权重 · '+balance.score+' 分',balance.lines.map((line,k)=>{
    const [head,text]=line.split('｜');return k===3?['统计范围',line]:[head,text];
  }));
  root.append(location.group,kpiArea,rules,tabs,body);tabs.children[pages.findIndex(([id])=>id===currentAnalysis)].click();location.load();
}
$('#editor').addEventListener('close',()=>{if(!$('#report').hidden)report();});


const pricePolicy='未填写价格时，按同品类已填买入价的中位数暂估，标注“待补全价格”。无同类价格时不计入金额。';
function missingPrice(i){return i.price==null||String(i.price).trim()===''||!Number.isFinite(Number(i.price))||Number(i.price)<0;}
function pricing(items){
  const samples=new Map(),medians=new Map();
  for(const i of items){
    if(missingPrice(i))continue;
    if(!samples.has(i.category))samples.set(i.category,[]);
    samples.get(i.category).push(Math.round(Number(i.price)*100));
  }
  for(const [category,values] of samples){
    values.sort((a,b)=>a-b);
    const mid=Math.floor(values.length/2);
    medians.set(category,Math.round((values[mid]+values[Math.floor((values.length-1)/2)])/2)/100);
  }
  const definitions=[
    ['top','上装','#c14d38', ['吊带','卫衣','针织衫','衬衫','T恤','背心','长袖上衣']],
    ['bottom','下装','#377e76',['裙裤','牛仔裤','短裤','半身裙','西裤','运动裤','直筒裤','阔腿裤','休闲裤']],
    ['outerwear','外套','#c38939',['羽绒服','风衣','西装','大衣','开衫','夹克']],
    ['dress','连衣裙','#9977a6',['吊带裙','衬衫裙','针织裙','长裙','短裙']],
    ['shoes','鞋履','#5876a0',['运动鞋','高跟鞋','靴子','乐福鞋','凉鞋','平底鞋']],
    ['bag','包袋','#a87963',['托特包','斜挎包','双肩包','手提包']]
  ];
  const aliases={'长袖上衣':/长袖/,'吊带':/吊带|细肩带/,'衬衫':/衬衫|衬衣/,'针织衫':/针织|毛衣|开衫|knit/i,'T恤':/短袖|T恤|短T|tee/i,'半身裙':/裙/,'直筒裤':/直筒/,'阔腿裤':/阔腿/,'西裤':/西裤|西装裤/,'夹克':/夹克|皮衣|机车/,'靴子':/靴/,'运动鞋':/运动鞋|跑鞋|球鞋|板鞋/,'平底鞋':/平底|芭蕾/,'针织裙':/针织/,'吊带裙':/吊带/,'牛仔裤':/牛仔.*裤/};
  for(const k of new Set(items.map(i=>i.category)))if(!definitions.some(d=>d[0]===k))definitions.push([k,api.labels[k]||'其他','#947d73',[]]);
  const estimates={'吊带':69,'T恤':79,'背心':59,'针织衫':189,'衬衫':159,'卫衣':199,'牛仔裤':229,'短裤':99,'半身裙':169,'西裤':219,'羽绒服':699,'风衣':459,'大衣':599,'开衫':229,'夹克':359,'西装':399,'靴子':459,'运动鞋':329,'凉鞋':179,'高跟鞋':269,'平底鞋':199,'吊带裙':189,'长裙':289,'托特包':199};
  function typeOf(item){const cat=item.category;
    const type=definitions.find(d=>d[0]===cat)[3].find(k=>aliases[k]?.test(item.name)||item.name.includes(k))||'其他';
    return type;
  }
  function priceOf(item,type=typeOf(item)){const cat=item.category;
    const estimated=missingPrice(item);
    if(!estimated)return {price:Number(item.price),estimated};
    if(medians.has(cat))return {price:medians.get(cat),estimated};
    if(!demoOn())return {price:null,estimated};
    const base=estimates[type]??({top:129,bottom:179,outerwear:369,dress:259,shoes:239,bag:269}[cat]??99);
    const seed=Array.from(String(item.id)).reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);
    const price=3*Math.round(base*(0.84+(seed%33)/100));
    return {price,estimated};
  }
  return {definitions,typeOf,priceOf};
}
export function studioAssets(){
  const items=api.getItems(),entries=combined(),{priceOf}=pricing(items);
  const prices=new Map(items.map(i=>[i.id,priceOf(i).price]));
  const {rows,simulated}=costHistory(items,entries,prices);
  const {last}=wearStats(entries);
  const now=Date.parse(today());
  return {simulated,assets:new Map(rows.map(r=>{
    const {i,value,date,n}=r,days=365*(i.depreciation_years||lifeYears(i));
    const age=(now-Date.parse(date))/86400000;
    const gap=(now-Date.parse(last.get(i.id)))/86400000;
    return [i.id,{item:i,n,gap,price:value,pendingPrice:r.mockPrice,cpw:n&&value!=null?value/n:null,
      daily:value==null||!date?null:age>=0&&age<days?value/days:0,
      idle:gap>30, seasons:seasons(i),ready:i.availability==='available'&&api.evaluation(i).level!=='tight'}];
  }))};
}
function categoryPanel(items,amounts,attributes){
  const {definitions,typeOf,priceOf}=pricing(items);
  const panel=box();panel.classList.add('atlas');
  const names=new Map(definitions.map(([id,label])=>[id,label]));
  const synonyms=new Map(Object.entries({white:'白色',cream:'奶油色',black:'黑色',burgundy:'酒红色',blue:'蓝色','navy blue':'藏蓝色',navy:'藏蓝色','dark green':'深绿色',green:'绿色',gray:'灰色',grey:'灰色',beige:'米色',red:'红色',brown:'棕色',pink:'粉色',yellow:'黄色'}));
  const families=[
    ['黑色',/黑|墨色/],['米白',/白|奶|米色|象牙|香槟/],['灰色',/灰|银/],
    ['蓝紫',/蓝|紫|靛/],['棕驼',/驼|咖|棕|卡其|焦糖|褐/],
    ['绿色',/绿|青|橄榄/],['暖彩',/红|橙|粉|黄|橘|珊瑚|金/]
  ];
  const ranges=['低于 300','300–599','600–899','900–1499','1500 及以上'];
  const data=items.map(item=>{
    const cat=item.category, label=item.ai_tags?.colors?.[0]||item.colors?.[0]||'未标注';
    const type=typeOf(item);
    const hue=synonyms.get(String(label).trim().toLowerCase())||label;
    const color=families.find(([,pattern])=>pattern.test(hue))?.[0]||'其他';
    const {estimated,price}=priceOf(item,type);
    amounts.set(item.id,price);
    attributes.set(item.id,{type,color});
    const band=price==null?'':ranges[[300,600,900,1500,Infinity].findIndex(limit=>price<limit)];
    return {item,cat,type,color,price,band,estimated,months:seasons(item)};
  });
  let season='',cat='',color='',type='',band='';
  const pct=(n,d)=>Math.round(100*n/(d||1))+'%';
  const tally=(list,key)=>{const m=new Map();for(const i of list)m.set(i[key],(m.get(i[key])||0)+1);return [...m].sort((a,b)=>b[1]-a[1]);};
  const icons=['M4 23Q2 6 27 4Q28 25 4 23M3 28L20 11M12 19V12','M16 1V5M16 27V31M1 16H5M27 16H31M5 5L8 8M24 24L27 27M5 27L8 24M24 8L27 5M24 16A8 8 0 1 1 8 16A8 8 0 1 1 24 16','M16 30V4M16 24L4 14M16 24L28 14M16 17L8 7M16 17L24 7M6 21L16 26L26 21','M16 1V31M3 8L29 24M3 24L29 8M11 4L16 9L21 4M11 28L16 23L21 28M4 14L10 12L9 6M28 18L22 20L23 26'];
  function filterButton(text,active,action,cls='achip'){
    const b=btn(text,()=>{action();draw();},cls);
    b.setAttribute('aria-pressed',active);return b;
  }
  function draw(){
    const validSeason=i=>!season||(season==='未定'?!i.months.length:i.months.includes(season));
    const validCat=i=>(!cat||i.cat===cat)&&(!type||i.type===type);
    const validColor=i=>!color||i.color===color;
    const prices=data.filter(i=>i.price!=null&&validCat(i)&&validSeason(i)&&validColor(i));
    const subset=data.filter(i=>!band||i.band===band);
    const pool=subset.filter(i=>validCat(i)&&validColor(i));
    const cats=subset.filter(i=>validSeason(i)&&validColor(i));
    const hues=subset.filter(i=>validSeason(i)&&validCat(i));
    const result=pool.filter(validSeason);
    const reset=btn('↺  重置筛选',()=>{season=cat=color=type=band='';draw()},'achip');
    const heading=row(node('h3','衣橱构成分析'),reset);
    const cards=node('div','','acards');
    [...'春夏秋冬'].forEach((s,j)=>{
      const n=pool.filter(i=>i.months.includes(s)).length;
      const b=filterButton('',season===s,()=>season=season===s?'':s,'aseason');
      b.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="'+icons[j]+'"/></svg>';
      b.append(node('span',s+'季'),node('b',n+' 件'),node('small',pct(n,pool.length)),node('i'));
      b.style.setProperty('--share',pct(n,pool.length));cards.append(b);
    });
    heading.insertBefore(filterButton('全年',!season,()=>season=''),reset);
    if(data.some(i=>!i.months.length))heading.insertBefore(filterButton('季节未定',season==='未定',()=>season=season?'':'未定'),reset);
    const donut=node('div','','adon'),legend=node('div','','alegend');
    const total=node('div');total.append(node('b',result.length),node('small','筛选结果 · 件'));
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 120 120');
    donut.append(svg,total);
    let offset=0;
    const volumeOrder=definitions.map(([id])=>id).sort((a,b)=>cats.filter(i=>i.cat===b).length-cats.filter(i=>i.cat===a).length);
    const tones=['#cd6046','#e47d57','#ed996b','#f4b184','#f7c9a5','#f9ddc6'];
    for(const [id,label] of definitions){
      const tone=tones[Math.min(volumeOrder.indexOf(id),tones.length-1)];
      if(!data.some(i=>i.cat===id)&&definitions.findIndex(d=>d[0]===id)>4)continue;
      const n=cats.filter(i=>i.cat===id).length,share=n/(cats.length||1);
      const change=()=>{cat=cat===id?'':id;type='';};
      const b=filterButton('',cat===id,change,'acat');
      b.append(node('i'),node('span',label),node('b',n+' 件'),node('small',pct(n,cats.length)));
      b.firstChild.style.background=tone;legend.append(b);
      if(!n)continue;
      const arc=document.createElementNS(svg.namespaceURI,'circle');
      const length=share*100;
      for(const [key,val] of Object.entries({cx:60,cy:60,r:46,pathLength:100,stroke:tone,'stroke-width':cat===id?21:16,'stroke-dasharray':(length-Math.min(length*.15,1.2))+' 100','stroke-dashoffset':-offset,fill:'none'}))arc.setAttribute(key,val);
      const title=document.createElementNS(svg.namespaceURI,'title');title.textContent=label+' '+n+' 件 · '+pct(n,cats.length);arc.append(title);
      arc.style.opacity=cat&&cat!==id?'.36':'1';arc.onclick=()=>b.click();svg.append(arc);offset+=length;
    }
    const ring=row(donut,legend);ring.className='aring';
    const tree=node('div','','atree');
    const colors=tally(hues,'color');
    function split(list,x,y,w,h){
      if(!list.length)return;
      if(list.length===1){
        const [name,n]=list[0],hex=({'米白':'#efe4d2','蓝紫':'#aabdd9','暖彩':'#f3ab95','绿色':'#adcdb3','灰色':'#d2ccc9','黑色':'#514f54','棕驼':'#dcba95'}[name]||paint(name)),rgb=hex.match(/[a-f0-9]{2}/gi).map(v=>parseInt(v,16));
        const action=()=>color=color===name?'':name;
        const tile=filterButton('',color===name,action,'atile');
        Object.assign(tile.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%',background:hex,color:rgb[0]*.3+rgb[1]*.59+rgb[2]*.11>150?'#31271f':'white'});
        tile.title=name+' · '+n+' 件 · '+pct(n,hues.length);tile.setAttribute('aria-label',tile.title);
        tile.append(node('b',name));tile.append(node('small',pct(n,hues.length)));tree.append(tile);
        return;
      }
      const sum=list.reduce((v,e)=>v+e[1],0);let a=list[0][1],k=1;
      while(k<list.length-1&&Math.abs(a+list[k][1]-sum/2)<Math.abs(a-sum/2))a+=list[k++][1];
      const f=a/sum;
      if(w*2>h){split(list.slice(0,k),x,y,w*f,h);split(list.slice(k),x+w*f,y,w*(1-f),h);}
      else{split(list.slice(0,k),x,y,w,h*f);split(list.slice(k),x,y+h*f,w,h*(1-f));}
    }
    split(colors,0,0,100,100);
    const charts=grid(box(row(node('h3','品类结构'),node('small',cats.length+' 件')),ring),box(row(node('h3','颜色分布'),node('small',hues.length+' 件')),tree));
    const distribution=box(row(node('h3','价格分布'),node('small','元 / 件')));
    const counts=new Map(tally(prices,'band'));
    for(const value of ranges){
      const n=counts.get(value)||0;
      const b=filterButton('',band===value,()=>band=band===value?'':value,'aprice');
      b.append(node('span',value),node('i'),node('b',n+' 件'));
      b.style.setProperty('--depth',String(.32+.63*n/Math.max(1,...counts.values())));b.style.setProperty('--amount',n/Math.max(1,...counts.values())*100+'%');
      b.title=value+' 元 · '+pct(n,prices.length);distribution.append(b);
    }
    distribution.append(node('small','共 '+prices.length+' 件 · 合计 ¥'+prices.reduce((sum,i)=>sum+i.price,0).toLocaleString('zh-CN',{maximumFractionDigits:2})));
    charts.append(distribution);
    const active=row(node('strong','匹配 '+result.length+' 件'));
    for(const [value,clear] of [[season,()=>season=''],[names.get(cat),()=>{cat=type=''}],[color,()=>color=''],[band&&band+' 元',()=>band=''],[type,()=>type='']]){
      if(value)active.append(filterButton(value+' ×',true,clear));
    }
    const chips=node('div','','styleicons');
    const options=cats.filter(i=>!cat||i.cat===cat);
    const totals=new Map(tally(options,'type'));
    const styles=[...new Set(definitions.filter(d=>!cat||cat===d[0]).flatMap(d=>d[3]))];
    styles.push('其他');
    const priority=['T恤','衬衫','针织衫','卫衣','吊带'];
    styles.sort((a,b)=>(priority.includes(a)?priority.indexOf(a):9)-(priority.includes(b)?priority.indexOf(b):9));
    for(const name of ['全部',...styles]){
      const n=name==='全部'?options.length:totals.get(name)||0;
      if(!n&&name!=='全部'&&name!==type&&!['T恤','衬衫','针织衫','卫衣','吊带'].includes(name))continue;
      const value=name==='全部'?'':name;
      const b=filterButton('',type===value,()=>type=type===value?'':value,'styleicon');
      b.append(styleIcon(name),node('span',name),node('small',String(n)));
      b.disabled=!n&&name!=='全部'&&name!==type;
      chips.append(b);
    }
    const gallery=node('div','','agallery');
    for(const {item,price,estimated} of result){
      const fig=node('figure');fig.append(pic(item),node('figcaption',item.name),node('small',price==null?'待补全价格':cash(price)+(estimated?' · 待补全价格':'')));gallery.append(fig);
    }
    const top=result.filter(i=>i.cat==='top').length,bottom=result.filter(i=>i.cat==='bottom').length;
    const popular=tally(result,'color')[0];
    let msg='暂无匹配衣物，可取消一项筛选。';
    if(result.length){
      msg=color?'所选范围内，'+color+'有 '+result.length+' 件，占全部 '+hues.length+' 件的 '+pct(result.length,hues.length)+'。':cat?names.get(cat)+'中，'+popular[0]+'有 '+popular[1]+' 件，占 '+pct(popular[1],result.length)+'。':
      '当前有 '+top+' 件上装、'+bottom+' 件下装。'+(top+bottom&&Math.max(top,bottom)>=2*Math.min(top,bottom)?(top>bottom?'下装':'上装')+'选择较少，可优先尝试一衣多穿。':'');
      if(type)msg=type+'共 '+result.length+' 件，其中'+popular[0]+'占 '+pct(popular[1],result.length)+'。';
      else if(!color&&!cat)msg+=' 其中'+popular[0]+'最多，占 '+pct(popular[1],result.length)+'。';
    }
    const note=node('div',msg,'anote');note.setAttribute('role','status');
    panel.replaceChildren(heading,cards,node('p','单品可跨季 · 点击图表联动筛选'),charts,active,chips,note,gallery);
    const foot=node('details');foot.append(node('summary','查看统计口径'),node('p',pricePolicy+'价格区间按整元向下取整。主色取首个颜色标签并合并相近色系，色块为近似色。季节优先使用标注，其次按适穿温度（春 16°C、夏 28°C、秋 18°C、冬 5°C）、保暖度或名称估算。点击品类可查看细分。'));panel.append(foot);
    const selected=chips.querySelector('[aria-pressed=true]');if(selected)chips.scrollLeft=Math.max(0,selected.offsetLeft-chips.clientWidth/2+selected.offsetWidth/2);
  }
  draw();return panel;
}

function styleIcon(name){
  const shirt='M9 4 4 6 1 12 6 14 7 12V25H21V12L22 14 27 12 24 6 19 4';
  const long='M10 3 5 5 1 22 5 23 8 13V25H20V13L23 23 27 22 23 5 18 3';
  let path=({
    '全部':'M3 3H12V12H3ZM16 3H25V12H16ZM3 16H12V25H3ZM16 16H25V25H16Z',
    'T恤':shirt+'Q14 12 9 4Z',
    '衬衫':long+'H10L8 7 12 10 14 6 16 10 20 7 18 3M14 6V25M16 13H18',
    '针织衫':long+'Q14 9 10 3M8 21H20M10 10L14 14 18 10M10 15L14 19 18 15',
    '卫衣':long+'Q14 15 10 3Q14 0 18 3M10 21L11 16H17L18 21ZM12 8V12M16 8V11',
    '吊带':'M8 3V10L6 24Q14 26 22 24L20 10V3M8 10Q14 15 20 10',
    '背心':'M8 3H11Q14 12 17 3H20Q19 10 22 12V25H6V12Q9 10 8 3Z',
    '半身裙':'M9 4H19L25 23Q14 26 3 23ZM8 8H20M12 9L10 24M16 9L18 24',
    '短裤':'M6 5H22L25 21H16L14 14 12 21H3ZM6 9H22',
    '其他':'M11 7A3 3 0 1 1 14 10V13L3 20Q1 23 5 23H23Q27 23 25 20L14 13'
  })[name];
  if(!path){
    if(/裤/.test(name))path='M7 3H21L23 25H16L14 10 12 25H5ZM7 7H21M11 7Q11 11 7 11M17 7Q17 11 21 11';
    else if(/裙/.test(name))path='M9 3H11Q14 9 17 3H19L18 12 24 24H4L10 12ZM10 12H18';
    else if(/鞋|靴/.test(name))path='M3 10Q8 15 12 8L20 16Q26 16 26 22H2ZM3 19H25M13 12L15 10M16 14L18 12';
    else if(/包/.test(name))path='M5 10H23L25 24H3ZM9 13V8A5 5 0 0 1 19 8V13';
    else path=long+'H10L14 12 18 3M14 12V25M9 17H12M16 17H19';
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 28 28');svg.setAttribute('aria-hidden','true');
  const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);return svg;
}

function demoOn(){return false}
function combined(){return read(key)}
let cityMonths=[],reportPlace='';
function seasonCalendar(place,province,latitude){
  // 穿衣季节模板，不推断历史实测天气。
  if(/三亚|西双版纳/.test(place))return '夏夏夏夏夏夏夏夏夏夏夏夏';
  if(/海南/.test(province))return '春春夏夏夏夏夏夏夏夏夏秋';
  if(/昆明|大理|丽江/.test(place))return '冬春春春春春夏夏秋秋秋冬';
  if(/西藏|青海/.test(province))return '冬冬冬冬春春春秋秋冬冬冬';
  if(latitude<25||/广东|广西|香港|澳门|台湾/.test(province))return '春春春夏夏夏夏夏夏夏秋秋';
  if(latitude>=43||/黑龙江|吉林/.test(province))return '冬冬冬春春夏夏夏秋冬冬冬';
  if(latitude>=36||/北京|河北|天津|辽宁|内蒙古|新疆|山西|山东/.test(province))return '冬冬冬春春夏夏夏秋秋冬冬';
  if(latitude<29||/福建|江西|湖南/.test(province))return '冬冬春春夏夏夏夏夏秋秋冬';
  return '冬冬春春春夏夏夏夏秋秋冬';
}
function efficiency(items,prices,readyIds,entries,update,spending){
  const purchases=new Map(spending.rows.map(r=>[r.i.id,r]));
  const panel=node('div','','efficiency quad-board');
  const left=node('div','','quad-main'),right=box();right.classList.add('quad-details');
  panel.append(left,right);
  const all=wearStats(entries),now=new Date(),end=today();
  const rows=items.map(i=>{
    const id=i.id,n=all.counts.get(id)||0,last=all.last.get(id),price=prices.get(id);
    return {i,id,n,last,price,cpw:n&&price!=null?price/n:null,gap:last?(Date.parse(end)-Date.parse(last))/86400000:null};
  });
  const worn=rows.filter(r=>r.cpw!=null);
  const wearThreshold=5;
  const avgY=worn.reduce((a,r)=>a+r.cpw,0)/(worn.length||1);
  let costMode=false,reference=0;
  const metric=r=>costMode?r.cpw:r.price;
  const quadrant=r=>r.n>wearThreshold?(metric(r)>reference?'重金战袍':'衣橱主力'):(metric(r)>reference?'闲置刺客':'凑数款');
  const matchesZone=r=>r.price==null?!zone:(!costMode||r.n>0)&&(!zone||quadrant(r)===zone);
  const valueNames=['闲置刺客','重金战袍','凑数款','衣橱主力'];
  const year=select([...new Set([now.getFullYear(),...entries.map(e=>Number(e.date.slice(0,4)))])].sort((a,b)=>b-a).map(String));
  year.setAttribute('aria-label','热力图年份');
  const cats=[...new Set(items.map(i=>i.category))];
  const category=select(['全部品类',...cats.map(c=>c==='legwear'?'袜类':api.labels[c]||c)]);
  category.setAttribute('aria-label','散点图品类');
  const seasonFilter=select(['全部季节','春季','夏季','秋季','冬季']);
  seasonFilter.setAttribute('aria-label','散点图适穿季节');
  const order=select(['按穿着次数排序','按价值排序','按最近穿着排序']);
  order.setAttribute('aria-label','单品排序');
  const days=select(['超过 14 天','超过 30 天','超过 60 天','超过 90 天']);
  days.setAttribute('aria-label','当季闲置天数');days.selectedIndex=[14,30,60,90].indexOf(idleDays);
  let month=null,point=null,view='全部',zone='',current=all;
  const quadrantFilter=select(['全部象限',...valueNames]);
  quadrantFilter.setAttribute('aria-label','四象限分类');
  quadrantFilter.onchange=()=>{point=null;zone=valueNames[quadrantFilter.selectedIndex-1]||'';draw();};
  const months=()=>Array.from({length:12},(_,m)=>{
    const prefix=year.value+'-'+pad(m+1);
    const stats=wearStats(entries.filter(e=>e.date.startsWith(prefix)));
    return {m,stats,n:[...stats.counts.values()].reduce((a,b)=>a+b,0),size:stats.counts.size};
  });
  const clearPoint=()=>{point=null;zone='';view='全部';};
  year.onchange=()=>{month=null;clearPoint();draw();};
  seasonFilter.onchange=category.onchange=()=>{point=null;view='全部';draw();};
  order.onchange=()=>detail();
  days.onchange=()=>{idleDays=[14,30,60,90][days.selectedIndex];update();chooseView('当季闲置');};
  function chooseView(name,mode=costMode){
    costMode=name==='当季无记录'?false:mode;
    clearPoint();view=name;month=null;category.selectedIndex=seasonFilter.selectedIndex=0;
    order.selectedIndex=name==='当季闲置'?1:0;draw();
  }
  function heatmap(){
    const series=months(),observed=series.filter(x=>x.n).sort((a,b)=>b.n-a.n);
    current=month==null?all:series[month].stats;
    const high=observed[0],low=observed.at(-1);
    const palette=['#fce0c8','#f7bd91','#ef9260','#db6439','#a83b24'];
    const max=high?.n||0,step=Math.max(1,Math.ceil(max/5));
    const matrix=node('div','','quad-months');
    const title=row(node('strong','月度穿着热力图'),year);
    const heat=box(title,matrix);
    for(const {m,n,size} of series){
      const b=btn('',()=>{
        month=month===m?null:m;clearPoint();category.selectedIndex=seasonFilter.selectedIndex=0;order.selectedIndex=0;draw();
      },'quad-month');
      const season=+year.value===now.getFullYear()&&m===now.getMonth()?reportSeason:cityMonths[m]||seasonOf(m);
      const head=node('span',(m+1)+'月'),cell=node('b',n||'—');
      const mark=high?.m===m?'🔥':low?.m===m&&low.n<high.n?'❄':'';
      b.dataset.season=season;b.title=(m+1)+'月 · '+season+'季 · '+(n?n+' 次 / '+size+' 件':'暂无记录');
      b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',month===m);
      b.disabled=!n;
      if(n){const j=Math.floor((n-1)/step);cell.style.background=palette[j];cell.style.color=j>2?'#fff':'#692f20';}
      b.append(node('small',season+mark),head,cell,node('small',size?size+'件':'—'));matrix.append(b);
    }
    const legend=row(node('small','次'));legend.classList.add('quad-legend');
    for(let j=0;j<5&&j*step<max;j++){
      const dot=node('i');dot.style.background=palette[j];
      const a=j*step+1,z=Math.min(max,(j+1)*step);
      legend.append(dot,node('small',a===z?a:a+'–'+z));
    }
    let msg='暂无穿着记录，可在穿搭日历中补录。';
    if(high){
      const focus=month==null?high:series[month];
      msg=(focus.m+1)+' 月'+(focus===high?'穿着次数最多，':'共')+focus.n+' 次，涉及 '+focus.size+' 件，平均每件 '+(focus.n/focus.size).toFixed(1)+' 次。';
      if(low.n<high.n)msg+=(low.m+1)+' 月记录最少（'+low.n+' 次）。';
      msg+=month==null?'点击月份查看高频单品。':'再次点击可取消筛选。';
    }
    heat.append(legend,node('div',msg,'quad-tip'),node('small',reportPlace+' · 当月按顶部季节，其余按城市分区估算。仅比较有记录月份，首尾月可能不完整。'));
    return heat;
  }
  function inScope(r){
    return (!seasonFilter.selectedIndex||seasons(r.i).includes(seasonFilter.value[0]))&&(!category.selectedIndex||r.i.category===cats[category.selectedIndex-1]);
  }
  function filtered(){
    return rows.filter(r=>inScope(r)&&(month==null||current.counts.has(r.id)));
  }
  function selectRows(name){
    return filtered().filter(r=>{
      const eligible=r.i.availability!=='retired'&&seasons(r.i).includes(reportSeason);
      if(name==='当季所有')return eligible;
      if(name==='当季无记录')return eligible&&!r.n;
      if(name==='当季闲置')return seasonalIdle(r.i,r.gap);
      return true;
    });
  }
  function scatter(){
    quadrantFilter.selectedIndex=valueNames.indexOf(zone)+1;
    const modes=row();modes.classList.add('pace-toggle');
    for(const [j,label] of ['购买价值','穿着成本'].entries()){
      const b=btn(label,()=>{
        if(costMode===!!j)return;
        costMode=!!j;point=null;zone='';
        if(costMode&&view==='当季无记录')view='当季所有';
        draw();
      });
      b.setAttribute('aria-pressed',costMode===!!j);modes.append(b);
    }
    const head=row(row(node('strong','衣橱四象限'),modes),row(category,seasonFilter,quadrantFilter));
    head.style.justifyContent='space-between';
    const wrap=box(head);wrap.classList.add('quad-scatter');
    const plot=node('div','','quad-plot'),tooltip=node('div','','quad-hover');tooltip.hidden=true;
    const scope=rows.filter(r=>r.price!=null&&inScope(r)),values=scope.map(r=>r.price).sort((a,b)=>a-b);
    const mid=Math.floor(values.length/2);
    reference=costMode?avgY:!values.length?0:values.length%2?values[mid]:(values[mid-1]+values[mid])/2;
    const maxPrice=Math.max(...rows.map(r=>r.price),1);
    const maxX=Math.max(...rows.map(r=>r.n),0),maxY=Math.max(...(costMode?worn:scope).map(metric),reference*1.55,1);
    const x=n=>Math.sqrt(n/Math.max(maxX,wearThreshold*2))*92+4,y=v=>96-Math.sqrt(v/maxY)*92;
    plot.style.setProperty('--x',x(wearThreshold)+'%');plot.style.setProperty('--y',y(reference)+'%');
    const vertical=node('i','','qvertical'),horizontal=node('i','','qhorizontal');
    plot.append(vertical,horizontal);
    for(const [j,label] of valueNames.entries()){
      const caption=j===0?btn(label,()=>{point=null;zone=zone===label?'':label;draw();},'qcaption q0'):node('span',label,'qcaption q'+j);
      if(j===0)caption.setAttribute('aria-pressed',zone===label);
      plot.append(caption);
    }
    const visible=selectRows(view).filter(r=>metric(r)!=null&&matchesZone(r));
    for(const r of visible){
      const dot=btn('',()=>{point=point===r.id?null:r.id;draw();},'qdot');
      dot.dataset.q=valueNames.indexOf(quadrant(r));
      const size=costMode?13:10+Math.round(7*Math.sqrt(r.price/maxPrice));
      dot.style.width=dot.style.height=size+'px';
      const description=r.i.name+' · '+cash(r.price)+(purchases.get(r.id).mockPrice?'（待补全价格）':'')+'\n'+r.n+' 次 · '+(r.n?cash(r.cpw)+'/次':'暂无穿着记录');
      dot.setAttribute('aria-pressed',point===r.id);dot.setAttribute('aria-label',description+' · '+quadrant(r));
      dot.style.left=x(r.n)+'%';dot.style.top=y(metric(r))+'%';
      function show(){
        tooltip.replaceChildren(pic(r.i),node('div',description));
        tooltip.style.left=x(r.n)>50?'2%':'auto';tooltip.style.right=x(r.n)>50?'auto':'2%';
        tooltip.style.top=y(metric(r))>50?'4%':'auto';tooltip.style.bottom=y(metric(r))>50?'auto':'4%';tooltip.hidden=false;
      }
      dot.onmouseenter=dot.onfocus=show;dot.onmouseleave=dot.onblur=()=>tooltip.hidden=true;
      plot.append(dot);
    }
    if(!visible.length)plot.append(node('span',costMode?'暂无匹配的已穿单品':'暂无匹配单品','qempty'));
    layout.disconnect();layout.observe(plot);
    plot.append(tooltip);
    const filters=row();filters.classList.add('qfilters');
    for(const name of valueNames){
      const b=btn(name,()=>{point=null;zone=zone===name?'':name;draw();},zone===name?'':'light');filters.append(b);
    }
    const benchmark=(costMode?'单次成本 · 均值 ':'购买价格 · 中位数 ')+((costMode?worn:scope).length?cash(reference):'—');
    wrap.append(node('small','↑ '+benchmark+'　　超过 '+wearThreshold+' 次为高频'),plot,
      node('small','0　⟶　累计穿着次数 · 最多 '+maxX+' 次'),filters,
      node('small',(costMode?'横线为全衣橱已穿单品的平均单次成本，未穿单品不参与。':'横线为所选品类和季节的价格中位数。圆点越大，价格越高。无可用价格的单品不绘点。')+'坐标采用平方根刻度，密集点略微错开。'));
    return wrap;
  }
  function detail(){
    const rowsNow=selectRows(view).filter(r=>(!point||r.id===point)&&matchesZone(r));
    const tabs=row();tabs.classList.add('qfilters');
    for(const name of ['全部','当季所有','当季闲置','当季无记录']){
      const active=name===view&&!point&&!zone&&month==null&&!category.selectedIndex&&!seasonFilter.selectedIndex;
      tabs.append(btn(name,()=>chooseView(name),active?'':'light'));
    }
    const title=month==null?'单品穿着明细':(month+1)+'月穿着明细';
    const reset=btn('重置',()=>chooseView('全部'));
    const summary=row(node('strong',title),node('small','共 '+rowsNow.length+' 件单品'),reset);
    const options=row(order,days);
    const list=node('div','','quad-list');
    rowsNow.sort((a,b)=>order.selectedIndex===1?b.price-a.price:order.selectedIndex===2?(current.last.get(b.id)||'').localeCompare(current.last.get(a.id)||''):(current.counts.get(b.id)||0)-(current.counts.get(a.id)||0));
    for(const r of rowsNow){
      const name=btn('',()=>api.edit(r.i),'qd-photo');name.append(pic(r.i));
      const body=node('div'),n=current.counts.get(r.id)||0;
      const cost=node('small',cash(r.price)+(r.price!=null&&purchases.get(r.id).mockPrice?' · 待补全价格':'')+(r.cpw!=null?' · '+cash(r.cpw)+'/次 · ':' · '));
      if(r.price!=null){
        const label=quadrant(r);
        const badge=node('span',label);
        const [bg,fg]=[['#fbe4e0','#993f36'],['#faedcf','#81520e'],['#eee7e3','#674f45'],['#dff1e9','#24644f']][valueNames.indexOf(label)];
        badge.style.cssText=`display:inline-block;background:${bg};color:${fg};font-weight:700;padding:1px 5px;border-radius:6px;white-space:nowrap`;
        cost.append(badge);
      }
      const purchase=purchases.get(r.id);
      const bought=node('small','买入日期 · '+(purchase.date||'未填写')+(purchase.mockDate?'（演示）':''));
      body.append(node('strong',r.i.name),node('small',(month==null?'累计':'当月')+n+' 次 · '+(current.last.has(r.id)?'最近穿着 '+current.last.get(r.id):'暂无记录')),bought,cost);
      if(r.price!=null)body.append(paybackCurve(r,point===r.id));
      if((r.price!=null&&quadrant(r)==='闲置刺客')||purchases.get(r.id).progress<0.25)body.append(sellButton(r.i));
      const link=btn('试搭',()=>api.remix(r.id),'light');link.disabled=!readyIds.has(r.id);
      list.append(row(name,body,link));
    }
    if(!rowsNow.length)list.append(node('p','当前筛选下暂无单品。'));
    const hint=point?'已选单品 · 再点取消':zone||((month==null?'全部月份':year.value+' 年 '+(month+1)+' 月')+' · '+reportSeason+'季适穿筛选按当前城市判断');
    right.replaceChildren(summary,tabs,options,node('small',hint),list);
    if(zone==='闲置刺客'&&rowsNow.length)list.before(btn('批量生成转卖清单 · '+rowsNow.length+' 件',()=>resale(rowsNow.map(r=>r.i)),'resale-batch'));
  }
  function draw(){left.replaceChildren(heatmap(),scatter());detail();}
  const layout=new ResizeObserver(([{target:plot}])=>{
    const w=plot.clientWidth,h=plot.clientHeight,used=[];
    if(!w||!h)return;
    const cx=parseFloat(plot.style.getPropertyValue('--x'))*w/100;
    const cy=parseFloat(plot.style.getPropertyValue('--y'))*h/100;
    for(const dot of plot.querySelectorAll('.qdot')){
      const x=parseFloat(dot.style.left)*w/100,y=parseFloat(dot.style.top)*h/100;
      const q=Number(dot.dataset.q),half=dot.offsetWidth/2+1;
      let dx=0,dy=0;
      for(let i=0;i<900;i++){
        const radius=4*Math.sqrt(i),a=i*2.4;
        const px=x+radius*Math.cos(a),py=y+radius*Math.sin(a);
        if(px<half||py<half||px>w-half||py>h-half||(q%2?px<cx:px>cx)||(q<2?py>cy:py<cy))continue;
        if(used.some(([u,v,h])=>Math.hypot(px-u,py-v)<half+h))continue;
        dx=px-x;dy=py-y;break;
      }
      dot.style.translate=dx+'px '+dy+'px';used.push([x+dx,y+dy,half]);
    }
  });
  panel.chooseView=chooseView;panel.redraw=draw;draw();return panel;
}

function decisions(items,prices,ready,entries,attributes){
  const board=node('div','','decision-board'),left=node('div','','decision-main'),right=box();
  right.classList.add('decision-side');board.append(left,right);
  const index=new Map(items.map(i=>[i.id,i]));
  const available=new Set(ready.map(i=>i.id));
  const selectedSeason=select(['当季','全部季节','春季','夏季','秋季','冬季']);
  const sort=select(['经典热榜 · 穿最多','近期常穿 · 近30天','整套折旧成本最低']);
  selectedSeason.ariaLabel='榜单季节';sort.ariaLabel='排行榜排序';
  const cutoff=new Date();cutoff.setDate(cutoff.getDate()-29);
  const history=entries.filter(e=>e.date<=today()&&e.pieces?.length>=2).sort((a,b)=>b.date.localeCompare(a.date));
  const used=new Set(entries.filter(e=>e.date<=today()).flatMap(e=>e.pieces.map(p=>p.id)));
  const islands=items.filter(i=>!used.has(i.id)&&i.availability!=='retired').sort((a,b)=>Number(available.has(b.id))-Number(available.has(a.id)));
  const signature=ps=>JSON.stringify(ps.map(p=>p.id).sort());
  const cost=ps=>ps.some(p=>prices.get(p.id)==null)?null:ps.reduce((s,p)=>s+prices.get(p.id),0);
  const temperature=s=>({春:17,夏:28,秋:16,冬:5})[s];
  const full=history.filter(e=>e.pieces.every(p=>index.has(p.id)));
  function groups(records){
    const map=new Map();
    for(const e of records){
      const key=signature(e.pieces);
      if(!map.has(key))map.set(key,{pieces:e.pieces.map(p=>index.get(p.id)),log:[],scene:e.scene});
      map.get(key).log.push(e);
    }
    return [...map.values()];
  }
  const targets=[
    ['通勤','通勤',/office|通勤|西装|西裤|衬衫/i,['挺括衬衫','直筒西裤','乐福鞋','羊毛大衣']],
    ['休闲','日常',/casual|休闲|牛仔|卫衣|针织/i,['基础圆领上衣','直筒牛仔裤','休闲鞋','短款夹克']],
    ['正式','晚宴',/formal|晚宴|正装|礼服|缎面|高跟/i,['真丝衬衫','垂感西裤','简约包跟鞋','修身西装']],
    ['运动','运动',/sport|运动|跑步|瑜伽|速干/i,['速干运动上衣','弹力运动裤','缓震跑鞋','运动外套']],
    ['度假','出游',/weekend|度假|旅行|出游|沙滩/i,['棉麻衬衫','宽松长裤','轻便步行鞋','防风外套']]
  ];
  const matches=(i,re)=>re.test([i.name,i.styles,i.occasions,i.ai_tags?.styles,i.ai_tags?.occasions].join(' '));
  const since=new Date();since.setDate(since.getDate()-89);
  const sceneSets=targets.map(([name,scene,re])=>{
    const logs=full.filter(e=>e.date>=iso(since)&&(e.scene===scene||e.scene===name||
      (name==='运动'&&e.pieces.filter(p=>matches(index.get(p.id),re)).length>=2)));
    const counts=wearStats(logs).counts;
    const [id,n]=[...counts].sort((a,b)=>b[1]-a[1])[0]||[null,0];
    const looks=groups(logs).sort((a,b)=>b.log.length-a.log.length);
    return {looks,main:index.get(id),n,total:logs.length,share:logs.length?Math.round(100*n/logs.length):0};
  });
  const seen=new Set(full.map(e=>signature(e.pieces)));
  function recordSeason(e){
    const m=Number(e.date.slice(5,7))-1;
    return e.date.slice(0,7)===today().slice(0,7)?reportSeason:cityMonths[m]||seasonOf(m);
  }
  function swaps(look,only,re){
    const s=recordSeason(look.log[0]),out=[];
    for(const old of look.pieces){
      if(only&&old.id!==only.id)continue;
      const rest=look.pieces.filter(p=>p.id!==old.id);
      if(!rest.every(p=>available.has(p.id)))continue;
      const others=ready.filter(p=>p.category===old.category&&!look.pieces.includes(p)&&seasons(p).includes(s)&&(!re||matches(p,re)));
      if(!others.length)continue;
      for(const o of suggest([...rest,...others],look.scene,temperature(s))){
        const added=o.pieces.find(p=>others.includes(p));
        if(!added||o.pieces.length!==look.pieces.length||!rest.every(p=>o.pieces.includes(p))||outfitCompatibility(o.pieces).value<0)continue;
        if(!seen.has(signature(o.pieces)))out.push({...o,added,old});
      }
    }
    return out.sort((a,b)=>Number(used.has(a.added.id))-Number(used.has(b.added.id)));
  }
  function swapCard(o){
    const card=box(node('strong',used.has(o.added.id)?'换一件，试试新组合':'让未穿单品上场'),
      node('p',o.old.name+' → '+o.added.name),preview(o.pieces),repeat(o));
    card.classList.add('dec-swap');return card;
  }
  let active,request,previousClimate;
  function open(title,button,scroll=true){
    request?.abort();active?.removeAttribute('aria-pressed');active=button;
    button?.setAttribute('aria-pressed','true');
    right.replaceChildren(row(node('strong',title),btn('购衣建议',shopping),btn('衣橱胶囊',capsule)));
    right.scrollTop=0;
    if(scroll&&right.getBoundingClientRect().top>=left.getBoundingClientRect().bottom-1)requestAnimationFrame(()=>right.scrollIntoView({block:'start'}));
  }
  function preview(ps){
    const tray=node('div','','dec-pics');
    for(const i of ps){
      const cell=node('div');cell.title=i.name;cell.append(pic(i));
      const tags=seasons(i);
      if(tags.length&&!tags.includes(reportSeason))cell.append(node('small',tags.length===1?tags[0]+'装':'跨季'));
      tray.append(cell);
    }
    return tray;
  }
  function repeat(look){
    const b=btn('一键复刻这套穿搭',()=>recordWear(look,look.scene),'dec-copy');
    if(!look.pieces.every(i=>available.has(i.id))){b.disabled=true;b.textContent='含暂不可穿单品';}
    return b;
  }
  function breakdown(look,b){
    open('搭配详情',b);
    right.append(preview(look.pieces),row(node('b','整套 '+cash(cost(look.pieces))),repeat(look)));
    if(look.options.length){
      right.append(node('p','保留其余单品，可换出 '+look.options.length+' 套没有穿着记录的组合。'));
      for(const o of look.options.slice(0,2))right.append(swapCard(o));
      if(look.options.length>2){
        const more=node('details');more.append(node('summary','查看其余 '+(look.options.length-2)+' 套'));
        more.ontoggle=()=>{if(more.open&&more.children.length===1)for(const o of look.options.slice(2))more.append(swapCard(o));};
        right.append(more);
      }
    }
    right.append(node('strong','原搭配单品'));
    for(const i of look.pieces)right.append(line(i,cash(prices.get(i.id))));
    right.append(node('strong','关联记录 · '+look.log.length+' 次'));
    for(const e of look.log)right.append(node('small',e.date+'　'+e.scene+(e.sample?' · 演示':'')+(e.note?' · '+e.note:'')));
  }
  function gap(k,b){
    const [name,,re,suggestions]=targets[k];
    const {looks,main,n,total,share}=sceneSets[k];
    open(name+' · 单品依赖',b);
    if(!main){right.append(node('p','近 90 天没有可分析的完整记录。可以先补录，暂不建议添置。'));return;}
    right.append(line(main,share+'%'),node('p','近 90 天共 '+total+' 次、'+looks.length+' 套。'+main.name+' 出现 '+n+' 次，去掉它还剩 '+looks.filter(l=>!l.pieces.includes(main)).length+' 套穿过的组合。'));
    if(total<3)right.append(node('small','记录不足 3 次，仅供参考。'));
    const other=looks.find(l=>!l.pieces.includes(main)&&l.pieces.every(i=>available.has(i.id)));
    const source=looks.find(l=>l.pieces.includes(main));
    const option=source&&swaps(source,main,re)[0];
    if(option)right.append(swapCard(option));
    if(other)right.append(box(node('strong','不靠它也能穿 · 历史备选'),preview(other.pieces),repeat(other)));
    if(!option&&!other){
      const alt=ready.filter(i=>i!==main&&i.category===main.category&&matches(i,re));
      const type=suggestions[['top','bottom','shoes','outerwear'].indexOf(main.category)]||api.labels[main.category];
      right.append(node('p',alt.length?'同类候选：'+alt.map(i=>i.name).join('、')+'。可去一衣多穿试搭。':total>=3?'暂无同场景替代款。如果经常需要换洗，可优先考虑'+type+'。':'先多记录几次，再决定是否添置。'));
    }
  }
  function chart(){
    const block=box(row(node('strong','场景缺口分析'),node('small','近 90 天 · 最常穿单品占比')));
    const focus=sceneSets.map((s,k)=>({...s,k})).filter(s=>s.total>=3).sort((a,b)=>b.share-a.share||b.total-a.total)[0];
    if(focus)block.append(node('p',targets[focus.k][0]+'最依赖同一件衣物。'+focus.total+' 次中有 '+focus.n+' 次穿了'+focus.main.name+'，点击查看替代方案。'));
    targets.forEach(([name],k)=>{
      const {main,n,total,share}=sceneSets[k],b=btn('',()=>gap(k,b),'dec-gap');
      const track=node('span'),bar=node('i');bar.style.width=share+'%';track.append(bar);
      b.append(node('b',name),track,node('span',total?main.name:'暂无记录'),node('b',total?n+'/'+total+' 次':'—'),node('b',total<3?'样本少':share+'%'));block.append(b);
    });
    block.append(node('small','条越长，越依赖同一件单品。日常计休闲，晚宴计正式，出游计度假。含两件及以上运动款也计入运动。'));
    return block;
  }
  function ranking(){
    selectedSeason.options[0].textContent='当季（'+reportSeason+'季）';
    const block=box(row(node('strong','常穿搭配 · 换一件再穿'),row(selectedSeason,sort)));
    const season=selectedSeason.selectedIndex===0?reportSeason:selectedSeason.selectedIndex===1?'':selectedSeason.value[0];
    const recent=sort.selectedIndex===1;
    const list=groups(full.filter(e=>{
      const s=recordSeason(e);
      return (!season||s===season)&&(!recent||e.date>=iso(cutoff));
    }));
    const cpw=l=>cost(l.pieces)==null?null:cost(l.pieces)/l.log.length;
    list.sort((a,b)=>sort.selectedIndex===2?(cpw(a)??Infinity)-(cpw(b)??Infinity):b.log.length-a.log.length);
    list.slice(0,5).forEach((l,j)=>{
      l.options=swaps(l);
      const b=btn('',()=>breakdown(l,b),'dec-look');
      const meta=node('div');meta.append(node('b',l.scene+' · 穿着 '+l.log.length+' 次'),node('small','整套折旧成本 '+cash(cpw(l))));
      meta.append(node('strong',l.options.length?'换一件可搭 '+l.options.length+' 套 ›':'查看穿着记录 ›'));
      b.append(node('em',String(j+1).padStart(2,'0')),preview(l.pieces),meta);
      const card=row(b,repeat(l));card.classList.add('dec-card');block.append(card);
    });
    block.append(node('small',list.length?'按穿着日期归季，整套折旧成本按次分摊 = 整套总价 ÷ 筛选期内整套穿着次数。复刻后确认保存到日历。':'暂无匹配记录，可切换到全部季节。'));
    return block;
  }
  function suggest(pool,sceneName,degrees,lockedId){
    if(degrees<=5)pool=pool.filter(i=>i.category!=='outerwear'||/羽绒|大衣|棉服|羊毛|棉袄/.test(i.name)||(!/风衣/.test(i.name)&&Number(i.warmth)>=4));
    return recommendOutfits({items:pool,snapshot:api.getSnapshot(),sceneName,degrees,lockedId}).outfits
      .filter(o=>degrees>5||o.pieces.some(p=>index.get(p.id)?.category==='outerwear'))
      .map(o=>({...o,scene:sceneName,pieces:o.pieces.map(p=>index.get(p.id))}));
  }
  async function remix(i,b){
    open('孤岛重组 · '+i.name,b);
    if(!available.has(i.id)){right.append(node('p','这件衣物目前不可穿，检查清洗状态或尺码后再试。'));return;}
    const tags=seasons(i),preferred=tags.includes(reportSeason)?reportSeason:tags[0]||reportSeason;
    const s=preferred==='冬'&&i.category==='outerwear'&&/西装|风衣|牛仔/.test(i.name)?'秋':preferred;
    const degrees=temperature(s),choices=new Map();
    for(const scene of scenes){
      const tights=i.category==='legwear'||/打底袜/.test(i.name);
      const pool=tights?ready.filter(p=>p.id!==i.id&&(p.category!=='bottom'||/裙/.test(p.name))):ready;
      for(const o of suggest(pool,scene,degrees,tights?undefined:i.id)){
        if(tights){
          if(!o.pieces.some(p=>p.category==='dress'||/裙/.test(p.name)))continue;
          o.pieces.push(i);
        }
        if(!o.pieces.some(p=>p.id===i.id))continue;
        const key=signature(o.pieces);
        if(!choices.has(key))choices.set(key,{...o,id:'choice-'+choices.size});
        if(choices.size>=3)break;
      }
      if(choices.size>=3)break;
    }
    const looks=[...choices.values()];
    if(!looks.length){right.append(node('p','没有可用的完整组合，建议检查适穿季节和可穿单品。'));return;}
    const status=node('small'),cards=node('div','','dec-remixes');
    right.append(status,cards);
    const render=(label,scores=new Map())=>{
      status.textContent=s+'季 · '+looks.length+' 套 · '+label;
      cards.replaceChildren();
      for(const o of looks){
        const card=box(node('strong',o.title),preview(o.pieces),node('small',o.pieces.map(i=>i.name).join(' ＋ ')));
        const reason=scores.get(o.id)?.reason;
        if(reason)card.append(node('p',reason));
        card.append(repeat(o));cards.append(card);
      }
    };
    render('已生成候选，AI 正在排序');
    const controller=request=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
    try{
      const outfits=looks.map(o=>({id:o.id,pieces:o.pieces.map(p=>({name:p.name,category:api.labels[p.category],colors:p.colors,styles:p.styles}))}));
      const response=await fetch('/api/ai/outfit-ranking',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({sceneName:looks[0].scene,degrees,outfits,style:api.getProfile()?.fields?.style?.value||''})});
      const data=await response.json();
      if(!response.ok||data.mode==='offline'||!data.ranking?.length)throw Error();
      const scores=new Map(data.ranking.map(r=>[r.id,r]));
      looks.sort((a,b)=>scores.get(b.id).score-scores.get(a.id).score);
      render('AI 风格精选',scores);
    }catch{render('AI 暂不可用，展示本地搭配');}
    finally{clearTimeout(timer);}
  }
  function islandList(){
    const block=box(node('strong','孤岛单品 · '+islands.length+' 件'),node('p',islands.length?'从未出现在穿搭记录中，收藏不计入。可试搭 '+islands.filter(i=>available.has(i.id)).length+' 件。':'每件在用单品都有穿着记录。'));
    const list=node('div','','dec-islands');
    for(const i of islands){
      const b=btn('',()=>remix(i,b),'light');b.append(pic(i),node('small',i.name+(available.has(i.id)?'':' · 暂不可穿')));
      const cell=node('div','','resale-island');const refresh=btn('焕新搭配',()=>remix(i,b),'island-refresh');refresh.disabled=!available.has(i.id);cell.append(b,refresh,sellButton(i,'生成转卖文案'));list.append(cell);
    }
    block.append(list);return block;
  }
  function capsule(){
    request?.abort();active?.removeAttribute('aria-pressed');
    const counts=wearStats(entries).counts;
    const pool=ready.filter(i=>seasons(i).includes(reportSeason)).sort((a,b)=>(counts.get(b.id)||0)-(counts.get(a.id)||0));
    const picks=Object.entries({top:5,bottom:3,shoes:3,outerwear:2,dress:2}).flatMap(([cat,n])=>pool.filter(i=>i.category===cat).slice(0,n));
    const core=[...new Set([...picks,...pool])].slice(0,15);
    const looks=new Map();
    for(const scene of ['通勤','日常']){
      for(const o of suggest(core,scene,temperature(reportSeason))){
        if(reportSeason==='冬'&&!o.pieces.some(p=>p.category==='outerwear'))continue;
        const key=signature(o.pieces);if(!looks.has(key))looks.set(key,o);
      }
    }
    const involved=new Set([...looks.values()].flatMap(o=>o.pieces));
    const hero=node('div','','dec-hero');
    hero.append(node('strong','衣橱胶囊潜力'),node('div',involved.size+' 件  →  '+looks.size+' 套'),node('small',reportSeason+'季 · 通勤与休闲组合，已去重'));
    right.replaceChildren(row(node('strong','当季搭配'),btn('购衣建议',shopping)),hero);right.scrollTop=0;
    if(!looks.size){right.append(node('p','当季可穿单品暂时无法组成完整搭配。点击左侧场景查看补充建议。'));return;}
    right.append(preview([...involved]),node('small','从当季可穿衣物中按品类和频次选取最多 15 件，统计实际生成的不同组合。'));
    const options=[...looks.values()],sample=box();let j=0;
    function next(){
      const o=options[j];
      sample.replaceChildren(row(node('strong',o.scene+' · '+(j+1)+' / '+options.length),btn('换一套',()=>{j=(j+1)%options.length;next();})),preview(o.pieces),repeat(o));
    }
    next();right.append(sample,node('small','点击场景、榜单或孤岛单品，在这里查看详情。'));
  }
  let supply,duplicates,seasonalPool;
  const recentEntries=entries.filter(e=>e.date>=iso(since)&&e.date<=today());
  const recentCounts=wearStats(recentEntries).counts;
  function diagnosis(){
    const winter=reportSeason==='冬',summer=reportSeason==='夏';
    const logged=recentEntries.filter(e=>recordSeason(e)===reportSeason);
    const days=new Set(logged.map(e=>e.date)).size;
    const owned=items.filter(i=>i.availability!=='retired'&&seasons(i).includes(reportSeason));
    seasonalPool=owned.filter(i=>available.has(i.id));
    const rules=[
      ['top','上装',1.5,winter?'米白高领针织衫':summer?'白色棉质短袖':'浅蓝长袖衬衫',winter?199:129],
      ['bottom','下装',2,winter?'深灰加绒直筒裤':'深灰直筒西裤',229],
      ['outerwear','外套',3,winter?'深灰长款羽绒服':summer?'轻薄防晒外套':'驼色短外套',winter?699:359],
      ['dress','连衣裙',2,winter?'长袖针织连衣裙':'收腰衬衫连衣裙',289],
      ['shoes','鞋履',3,winter?'黑色包跟短靴':'米白休闲鞋',winter?429:299]
    ];
    supply=rules.map(([cat,label,reuse,idea,budget])=>{
      const stock=owned.filter(i=>i.category===cat);
      const pool=stock.filter(i=>available.has(i.id));
      const freq=new Set(logged.filter(e=>e.pieces.some(p=>index.get(p.id)?.category===cat)).map(e=>e.date)).size;
      const min=days>=5?Math.ceil(7*freq/days/reuse):0;
      const max=min+1,n=pool.length;
      const idle=pool.filter(i=>!recentCounts.has(i.id));
      const alternatives={
        top:winter?['黑色高领抓绒卫衣','白色加绒长袖衬衫']:['白色棉质T恤','蓝色衬衫'],
        bottom:['藏蓝直筒牛仔裤',winter?'灰色羊毛西裤':'灰色西裤','黑色阔腿裤'],
        outerwear:winter?['驼色羊毛大衣','黑色羽绒服']:summer?[]:['米白风衣','浅蓝夹克'],dress:winter?['黑色羊毛长裙']:['蓝色衬衫裙','黑色长裙'],
        shoes:winter?['黑色包跟短靴','黑色保暖运动鞋']:['黑色乐福鞋','白色运动鞋']
      };
      const candidate=[idea,...alternatives[cat]].find(name=>!stock.some(i=>{
        const type=attributes.get(i.id).type;
        return i.name===name||name.includes(type)||type==='靴子'&&name.includes('靴');
      }));
      if(candidate)idea=candidate;
      const gap=Math.max(0,min-n),held=stock.length-n,missing=Math.max(0,gap-held);
      const status=days<5?'待观察':missing?'偏少':n<min?'先查状态':n>max&&idle.length?'偏多':n>max?'轮换充足':'够用';
      return {cat,label,reuse,idea,budget,stock,pool,idle,freq,days,min,max,n,gap,held,missing,status,candidate};
    });
    const clusters=new Map();
    for(const i of owned){
      const {type}=attributes.get(i.id);
      if(type==='其他')continue;
      const k=i.category+'-'+type;
      if(!clusters.has(k))clusters.set(k,{type,pieces:[]});
      clusters.get(k).pieces.push(i);
    }
    duplicates=[...clusters.values()].filter(g=>g.pieces.length>=2).map(g=>{
      const colors=g.pieces.map(i=>attributes.get(i.id).color);
      const same=colors.find((c,j)=>c!=='其他'&&colors.indexOf(c)!==j);
      const idle=g.pieces.filter(i=>!recentCounts.has(i.id));
      return {...g,same,idle};
    }).sort((a,b)=>b.idle.length-a.idle.length||Number(!!b.same)-Number(!!a.same)||b.pieces.length-a.pieces.length);
    const block=box(row(node('strong','衣橱供需诊断'),btn('查看购衣建议 ↗',()=>{shopping();revealSide();})));
    block.classList.add('buy-diagnosis');
    block.append(node('small',reportSeason+'季 · 近 90 天内有 '+days+' 天当季记录'+(logged.some(e=>e.sample)?'（含演示）':'')+' · 深色为当季可调用数，浅色为建议区间（含适穿本季的跨季款）'));
    const scale=Math.max(...supply.map(s=>Math.max(s.max,s.n)))+1;
    for(const d of supply){
      const b=btn('',()=>inspect(d,b),'buy-line');
      const track=node('span','','buy-track'),band=node('i'),bar=node('b');
      if(days>=5){band.style.left=100*d.min/scale+'%';band.style.width=100/scale+'%';track.append(band);}
      bar.style.width=100*d.n/scale+'%';track.append(bar);
      b.dataset.state=d.status;
      b.append(node('strong',d.label),track,node('span',d.n+' 件'),node('small',days>=5?'建议 '+d.min+'–'+d.max:'数据不足'),node('b',d.status));
      block.append(b);
    }
    const rule=node('details');
    rule.append(node('summary','建议数量怎么算？'),node('p','按当季记录中该品类出现的天数占比折算一周需求。假设每件上装每周穿 1.5 次，下装、连衣裙 2 次，鞋和外套 3 次，向上取整后预留 1 件。少于 5 天不判断。超出区间且有近 90 天未穿款才提示偏多。左右均按当季可调用数统计，排除清洗中、已停用和不合身单品。补购量从轮换缺口中扣除暂不可用件数，避免重复购买。'));
    block.append(rule);return block;
  }
  function revealSide(){
    if(right.getBoundingClientRect().top>=left.getBoundingClientRect().bottom-1)requestAnimationFrame(()=>right.scrollIntoView({block:'start'}));
  }
  function potential(d){
    if(d.impact)return d.impact;
    const sample={id:'__wardrobe_candidate__',name:d.idea,category:d.cat,availability:'available',warmth:reportSeason==='冬'?4:2,colors:[d.idea.slice(0,2)],occasions:['office','casual'],styles:[]};
    const combos=new Map();
    for(const sceneName of ['通勤','日常']){
      const result=recommendOutfits({items:[...seasonalPool,sample],snapshot:api.getSnapshot(),sceneName,degrees:temperature(reportSeason),lockedId:sample.id});
      for(const o of result.outfits){
        const ps=o.pieces.map(p=>p.id===sample.id?sample:index.get(p.id));
        if(!ps.includes(sample)||outfitCompatibility(ps).value<0)continue;
        if(reportSeason==='冬'&&!ps.some(p=>p.category==='outerwear'&&/大衣|羽绒|羊毛|棉服|棉袄/.test(p.name)))continue;
        combos.set(signature(ps),ps.filter(i=>i!==sample));
      }
    }
    const related=[...new Set([...combos.values()].flat())];
    d.impact={count:combos.size,related,idle:related.filter(i=>!recentCounts.has(i.id))};return d.impact;
  }
  function garmentDrawing(d){
    const colors={米白:'#ede6d6',白色:'#f6f3e9',黑色:'#42454b',灰色:'#898a8c',深灰:'#5a606c',藏蓝:'#374e70',蓝色:'#5c80ac',浅蓝:'#a1c4d8',驼色:'#b18b68'};
    const tone=colors[d.idea.slice(0,2)]||'#d4c7b2';
    const coat=d.cat==='outerwear',dress=d.cat==='dress',hood=/卫衣/.test(d.idea),puff=/羽绒/.test(d.idea);
    let body;
    if(d.cat==='bottom'){
      body='<path d="M27 11H73L76 32 81 110 55 111 50 44 45 111 19 110 24 32Z"/><path fill="none" d="M26 18H74M43 18V29Q43 35 50 35V18M26 31Q37 30 38 18M74 31Q63 30 62 18M21 105L45 106M55 106L79 105"/><circle cx="50" cy="15" r="1.6" fill="#ccb897"/>';
    }else if(d.cat==='shoes'){
      const boot=/靴/.test(d.idea);
      body=[0,1].map(n=>'<g transform="translate('+(n*14-8)+' '+(n*22-10)+')"><path d="M19 79L19 '+(boot?'34H49L52 62':'56Q35 68 44 51')+' Q62 68 78 72Q85 74 83 81H20Z"/><path d="M19 79H84V84H19Z" fill="#524c46"/><path fill="none" d="M36 61L41 78M52 68L60 63"/></g>').join('');
    }else{
      const hem=dress?109:coat?101:87;
      body='<path d="M36 17L20 23 6 73 19 77 29 45 '+(dress?'33 56 16 ':'26 ')+hem+' H'+(dress?84:74)+(dress?'L67 56 ':' ')+'L71 45 81 77 94 73 80 23 64 17Q50 33 36 17Z"/>';
      body+=hood?'<path d="M36 20Q28 5 50 5T64 20L50 32Z"/><path d="M34 58H66L70 73H30Z"/><path d="M46 26V45M54 26V45"/>':'<path d="M36 17V10H64V17Q50 36 36 17Z"/>';
      if(coat)body+='<path d="M50 24V100M29 66L40 61M71 66L60 61"/>';
      if(puff)body+='<path d="M28 36H72M28 49H72M28 62H72M28 75H72M28 88H72" fill="none"/>';
      if(dress)body+='<path d="M33 56H67M33 59H67"/>';
    }
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><defs><linearGradient id="fabric"><stop stop-color="'+tone+'"/><stop offset=".46" stop-color="'+tone+'"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient></defs><rect width="100" height="120" rx="11" fill="#f5f5f3"/><g fill="'+tone+'" stroke="#292d34" stroke-opacity=".34" stroke-linejoin="round" stroke-width="1.1">'+body+'</g><g fill="url(#fabric)" opacity=".19">'+body+'</g></svg>';
    const img=node('img');img.alt=d.idea+'款式示意图';img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    img.style.cssText='width:76px;height:91px;flex:none;border-radius:10px';
    return img;
  }
  function purchase(d){
    const {count,related,idle}=potential(d);
    const priority=shortages().indexOf(d)+1;
    const card=box();card.classList.add('buy-idea');
    const info=node('div');info.style.cssText='flex:1;min-width:135px';
    info.append(node('strong','建议配置：'+d.idea+' · 优先度 '+priority),
      node('p','现有可调用'+d.label+' '+d.n+' 件，'+d.days+' 个当季记录日中有 '+d.freq+' 天使用，调用率 '+Math.round(d.freq/d.days*100)+'%。距轮换下限 '+d.min+' 件还差 '+d.gap+' 件。'));
    card.append(row(garmentDrawing(d),info));
    if(d.held)card.append(node('small','另有 '+d.held+' 件暂不可用，恢复后仍需补充 '+d.missing+' 件。'));
    if(d.idle.length)card.append(node('small','先试搭已有的'+d.idle[0].name+'，仍不够轮换再买。'));
    else if(!d.candidate)card.append(node('small','已有相似款，购买前先核对穿着需求。'));
    if(count){
      card.append(node('b','预期效能：新增 '+count+' 套组合 · 带动 '+idle.length+' 件闲置资产'),
        node('small','预估配置预算：'+cash(Math.round(d.budget*0.8))+'–'+cash(Math.round(d.budget*1.2))+' / 件（待接入实时商品库）'),
        node('small','按新增 1 件测算 · 下方为可搭配的现有单品'));
      const tray=preview(related.filter(i=>i.image_path).slice(0,5));
      for(const img of tray.querySelectorAll('img')){
        img.style.background='#f5f5f3';
        img.onerror=()=>img.parentElement?.remove();
      }
      card.append(tray);
    }else card.append(node('small','未找到能直接组合的当季方案，建议先试穿，暂缓购买。'));
    return card;
  }
  function shortages(){
    return supply.filter(d=>d.missing).sort((a,b)=>b.missing-a.missing||b.freq-a.freq||potential(b).count-potential(a).count);
  }
  function stockList(ps){
    for(const i of [...ps].sort((a,b)=>(recentCounts.get(a.id)||0)-(recentCounts.get(b.id)||0))){
      const entry=line(i,'近90天 '+(recentCounts.get(i.id)||0)+' 次');
      if(available.has(i.id))entry.append(btn('重新搭配',()=>api.remix(i.id)));
      else entry.append(node('small','暂不可穿'));
      right.append(entry);
    }
  }
  function inspect(d,b){
    open(d.label+' · '+d.status,b);
    right.append(node('p','当季可调用 '+d.n+' 件，另有 '+d.held+' 件暂不可用。'+d.days+' 天记录中有 '+d.freq+' 天穿过，按每件每周 '+d.reuse+' 次轮换。'));
    if(d.missing)right.append(purchase(d));
    else right.append(node('strong',d.status==='偏多'?'先穿已有的 '+d.idle.length+' 件闲置款，暂停添置':d.status==='先查状态'?'先检查清洗状态和尺码':d.days<5?'记录还少，暂不判断':'暂时无需补购'));
    stockList(d.stock);
  }
  function shopping(){
    request?.abort();active?.removeAttribute('aria-pressed');right.scrollTop=0;
    const short=shortages();
    const surplus=supply.filter(d=>d.status==='偏多');
    right.replaceChildren(row(node('strong','智能补购清单'),btn('衣橱胶囊 ↗',capsule)));
    const lead=node('div','','dec-hero buy-lead');
    lead.append(node('strong',reportSeason+'季配置调仓建议'),node('div',supply[0].days<5?'先积累穿搭记录':short.length?short.length+' 项缺口待补充':'暂无配置缺口'));
    if(surplus.length)lead.append(node('p','建议暂停配置：'+surplus.map(d=>d.label).join('、')+'（当前冗余）'));
    if(short.length)lead.append(node('small','优先补充：'+short.map(d=>d.label+' '+d.missing+' 件').join(' / ')));
    right.append(lead,node('small','按补购缺口、调用率、预计新增组合数依次排序。统计当季可调用单品，含跨季款。款式图仅作示意，闲置指近 90 天无穿着记录。'));
    for(const d of short)right.append(purchase(d));
    right.append(node('strong','重复购买预警'),node('small','按当季同款式归组，优先显示闲置或同色系款。点击图片查看穿着次数与试搭入口。'));
    if(!duplicates.length)right.append(node('p','未发现当季同款式单品。'));
    for(const g of duplicates){
      const b=btn('',()=>{open(g.type+' · 购买前核对',b);stockList(g.pieces);},'buy-duplicate');
      b.append(node('b',g.type+' · '+g.pieces.length+' 件'+(g.same?' · 有'+g.same+'同色系':'')),preview(g.pieces),
        node('small',g.idle.length?'近 90 天有 '+g.idle.length+' 件无穿着记录，建议先试搭 ›':'近期都有穿着记录，购买前核对款式 ›'));
      right.append(b);
    }
  }

  board.redraw=()=>{
    const climate=JSON.stringify([reportSeason,cityMonths]);
    if(climate===previousClimate)return;
    previousClimate=climate;left.replaceChildren(ranking(),chart(),diagnosis(),islandList());shopping();
  };
  selectedSeason.onchange=sort.onchange=()=>{left.firstElementChild.replaceWith(ranking());capsule();};
  board.redraw();return board;
}

let currentAnalysis='structure', idleDays=30;
const seasonOf=m=>['冬','冬','春','春','春','夏','夏','夏','秋','秋','秋','冬'][m];
const cash=n=>n==null?'待补全价格':'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2});
function seasonalIdle(i,gap){
  return i.availability!=='retired'&&gap>idleDays&&seasons(i).includes(reportSeason);
}
const costRule='日均衣橱成本 = 当月所有单品摊销额之和 ÷ 当月已过天数。每件从买入当天起，每天摊销买价 ÷（预计年限 × 365），期满停止。默认年限：T 恤、短袖上衣、吊带上衣、背心和袜类 1 年；衬衫、针织衫、其他上装及鞋履 2 年；下装、连衣裙及其他品类 3 年；风衣、西装及其他外套 4 年；皮衣、羽绒服、大衣和包袋 5 年。环比以本月至今日均值与上月整月均值比较。';
const wearRule='近期参考按买价的 1/10 计算，限制在品类区间内。薄内搭和易耗品 5–10 元，常规外套 30–50 元，皮衣、羽绒服和大衣 50–100 元，其他 10–30 元。长期参考为买价 ÷（预计年限 × 每年参考穿着次数）。易耗品、鞋履和包袋每年按 40 次，外套和连衣裙 20 次，其他 30 次。累计穿到长期参考次数的 75% 即进入高效利用期。这些是估算，不设完成期限。';
function lifeYears({category:c,name=''}){
  if(c==='bag')return 5;
  if(c==='outerwear')return /羽绒|大衣|皮衣|皮夹克/.test(name)?5:/针织|开衫|毛衣/.test(name)?2:4;
  if(c==='dress'||c==='bottom')return 3;
  if(c==='shoes')return 2;
  if(c==='legwear')return 1;
  if(c==='top')return /衬衫|衬衣|针织|毛衣/.test(name)?2:/T\s*恤|短袖|短T|吊带|背心|薄.*内搭|tee/i.test(name)?1:2;
  return 3;
}
api.lifeYears=lifeYears;
function wearPlan(item,price){
  const years=lifeYears(item),coat=item.category==='outerwear'&&years>=4;
  const annual=years===1||['shoes','bag'].includes(item.category)?40:coat||item.category==='dress'?20:30;
  const [low,high]=years===1?[5,10]:coat?(years===5?[50,100]:[30,50]):[10,30];
  const limit=Math.max(low,Math.min(high,Math.round(price/10)));
  const lifetime=item.retirement_years||years;
  const target=Math.round(lifetime*annual);
  return {years:lifetime,annual,target,limit,first:Math.max(1,Math.ceil(price/limit))};
}
function costChange(now,prev){
  if(!prev)return now?'上月为零，暂无环比':'与上月持平';
  const pct=(now-prev)/prev*100;
  return Math.abs(pct)<0.05?'与上月持平':'较上月'+(pct>0?'上升':'下降')+Math.abs(pct).toFixed(1)+'%';
}
function costHistory(items,entries,prices){
  const end=today(),now=new Date(),day=86400000;
  const first=new Map(),counts=new Map();
  for(const e of entries){
    if(e.date>end)continue;
    for(const id of new Set(e.pieces.map(p=>p.id))){
      if(!first.has(id)||first.get(id)>e.date)first.set(id,e.date);
      if(!counts.has(id))counts.set(id,[]);
      counts.get(id).push(e.date);
    }
  }
  const cutoff=new Date(now);cutoff.setFullYear(now.getFullYear()-2);
  const rows=items.map(i=>{
    let date=i.purchase_date||'';
    const mockPrice=missingPrice(i);
    const mockDate=!date&&demoOn();
    if(mockDate){
      const seed=Array.from(String(i.id)).reduce((v,c)=>Math.imul(v^c.charCodeAt(0),16777619)>>>0,2166136261);
      const anchor=first.get(i.id)||'2026-12-13';
      date=new Date(Date.parse(anchor)-(seed%6===0?840:seed%164)*day).toISOString().slice(0,10);
      if(date>end)date=end;
    }
    if(!Number.isFinite(Date.parse(date))||date>end)date='';
    const value=prices.get(i.id);
    const n=(counts.get(i.id)||[]).filter(d=>!date||d>=date).length;
    const target=wearPlan(i,value).target,progress=Math.min(1,n/target);
    const remaining=value==null?null:Math.round(value*100*(1-progress))/100;
    return {i,date,value,n,mockDate,mockPrice,target,progress,remaining,old:!!date&&date<iso(cutoff)};
  });
  const simulated=rows.some(r=>r.mockDate||(demoOn()&&r.mockPrice&&r.value!=null))||entries.some(e=>e.sample);
  return costSeries(rows,now,end,day,simulated);
}
function costSeries(rows,now,end,day,simulated){
  const priced=rows.filter(r=>r.value!=null),known=priced.filter(r=>r.date);
  const total=rs=>rs.reduce((sum,r)=>sum+r.value,0);
  const months=[];
  for(let j=-11;j<=0;j++){
    const start=iso(new Date(now.getFullYear(),now.getMonth()+j,1));
    const stop=j===0?end:iso(new Date(now.getFullYear(),now.getMonth()+j+1,0));
    const days=1+(Date.parse(stop)-Date.parse(start))/day;
    const bought=known.filter(r=>r.date>=start&&r.date<=stop);
    const daily=known.reduce((sum,r)=>{
      const from=Math.max(Date.parse(start),Date.parse(r.date));
      const duration=(r.i.depreciation_years||lifeYears(r.i))*365;
      const to=Math.min(Date.parse(stop)+day,Date.parse(r.date)+duration*day);
      return sum+Math.max(0,to-from)/day*r.value/duration/days;
    },0);
    const prior=months.at(-1)?.daily;
    months.push({start,stop,bought,daily,amount:total(bought),spike:prior!=null&&daily>prior*1.2&&daily-prior>=1});
  }
  const byCategory=cat=>costSeries(rows.filter(r=>r.i.category===cat),now,end,day,simulated);
  return {months,rows,priced,known,total,simulated,byCategory};
}
function costSvg(tag,attrs){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
  return el;
}
function costMetric({months,known,simulated}){
  const points=months.slice(-6),last=points.at(-1),prior=points.at(-2);
  const state=known.length?costChange(last.daily,prior.daily):'缺少数据';
  const color=!known.length?'#927e72':last.spike?'#bf4839':state.includes('下降')?'#288265':'#986643';
  const card=box(node('small','日均衣橱成本'),node('b',known.length?'¥'+last.daily.toFixed(2)+' / 天':'—'));
  const low=Math.min(...points.map(m=>m.daily)),range=Math.max(0.01,...points.map(m=>m.daily-low));
  const spark=costSvg('svg',{viewBox:'0 0 104 26',width:'100%',height:26,role:'img','aria-label':'近半年日均成本 '+points.map(m=>m.daily.toFixed(2)).join('、')});
  spark.append(costSvg('polyline',{points:points.map((m,j)=>(2+j*20)+','+(23-20*(m.daily-low)/range)).join(' '),fill:'none',stroke:'var(--brick)','stroke-width':2,'stroke-linejoin':'round'}));
  const hint=node('small','● '+state+(simulated?' · 含演示':''));hint.style.color=color;
  card.append(spark,hint);
  return card;
}
const usageStages=['初遇期','陪伴期','充分利用期','高效利用期'];
const paceNames=['超出预期','合理利用','利用不足','进度滞后','观察期','暂不评估'];
function wearPace(r,calendar,asOf){
  const tags=seasons(r.i);
  if(!r.date||!tags.length)return {group:5,note:r.date?'缺少适穿季节':'缺少买入日期'};
  const start=Date.parse(r.date),stop=start+365*(r.i.retirement_years||lifeYears(r.i))*86400000;
  const now=Date.parse(asOf)+86400000;
  let elapsed=0,total=0;
  for(let cursor=start;cursor<stop;){
    const d=new Date(cursor),m=d.getUTCMonth();
    const next=Math.min(stop,Date.UTC(d.getUTCFullYear(),m+1,1));
    if(tags.includes(calendar[m]||seasonOf(m))){
      total+=(next-cursor)/86400000;
      elapsed+=Math.max(0,Math.min(next,now)-cursor)/86400000;
    }
    cursor=next;
  }
  if(!total)return {group:5,note:'当地暂无匹配的适穿月份'};
  const time=elapsed/total,expected=time*r.target;
  if(elapsed<30)return {time,group:4,note:'已累计 '+elapsed+' 个适穿日，满 30 天后评估'};
  const ratio=r.progress/time;
  const actualUnits=Math.min(r.n,r.target)*total*5,expectedUnits=r.target*elapsed;
  const group=actualUnits>=6*expectedUnits?0:actualUnits>=4*expectedUnits?1:actualUnits>=2*expectedUnits?2:3;
  const diff=r.n-Math.round(expected);
  const note=usagePct(ratio)+' · '+(diff?'比预期'+(diff>0?'多':'少')+'穿 '+Math.abs(diff)+' 次':'符合预期');
  return {time,group,note,elapsed,total};
}
const usageStage=p=>p>=0.75?3:p>=0.5?2:p>=0.25?1:0;
const usagePct=p=>Number((100*p).toFixed(1))+'%';
function usageBar(p){
  const bar=node('div','','usage-track'),fill=node('i');
  fill.style.width=p*100+'%';bar.append(fill);return bar;
}
function costPanel(data,readyIds){
  const root=node('section','','cost-section');
  const cats=[...new Set(data.rows.map(r=>r.i.category))];
  const filter=select(['全部品类',...cats.map(c=>c==='legwear'?'袜类':api.labels[c]||c)]);
  filter.setAttribute('aria-label','消费分析品类');
  const heading=row(node('h3','消费趋势与资产利用分析'),filter,node('small',data.simulated?'含演示数据 · 不代表真实支出':'仅统计已填写的数据'));
  root.append(heading);
  let mode=0,climate='';
  const draw=()=>{
    climate=JSON.stringify([reportPlace,cityMonths]);
    const scoped=filter.selectedIndex?data.byCategory(cats[filter.selectedIndex-1]):data;
    const board=costBoard(scoped,readyIds,mode,next=>{
      if(mode===next)return;
      mode=next;draw();
      root.querySelector('.pace-toggle [aria-pressed=true]').focus({preventScroll:true});
    });
    if(root.lastChild===heading)root.append(board);else root.lastChild.replaceWith(board);
  };
  filter.onchange=draw;
  root.refreshClimate=()=>{if(climate!==JSON.stringify([reportPlace,cityMonths]))draw();};
  draw();return root;
}
function costBoard({months,rows,priced,known,total},readyIds,mode,switchMode){
  const asOf=today(),pace=new Map(rows.map(r=>[r,wearPace(r,cityMonths,asOf)]));
  const board=node('div','','cost-board'),main=box(),side=box();
  board.append(main,side);side.classList.add('cost-side');
  const peak=months.reduce((a,b)=>b.amount>a.amount?b:a);
  const maxBar=Math.max(4,Math.ceil(peak.amount/400)*400);
  const maxLine=Math.max(4,Math.ceil(Math.max(...months.map(m=>m.daily))/4)*4);
  const legend=row(node('strong','月度置装与日均成本'),node('small','■ 新增金额（元）'),node('small','━ 日均成本（元/天）'));
  legend.classList.add('cost-legend');main.append(legend);
  const chart=node('div','','cost-chart'),buttons=[];
  const label=m=>Number(m.start.slice(5,7))+'月';
  function show(b,title,list,canRemix=false,subtitle=''){
    buttons.forEach(v=>v.setAttribute('aria-pressed',v===b));
    side.replaceChildren(row(node('strong',title),node('b',list.length+' 件')),node('p',subtitle||(list.some(r=>r.value!=null)?'已知买入金额 '+cash(total(list)):'暂无购入金额')));
    const scroll=node('div','','cost-list');
    for(const r of [...list].sort((a,b)=>b.value-a.value)){
      const detail=node('div');
      detail.append(node('strong',r.i.name),node('small',(r.date||'未填日期')+(r.mockDate?' · 演示日期':'')+' · 折旧 '+(r.i.depreciation_years||lifeYears(r.i))+' 年 · 预计报废 '+(r.i.retirement_years||lifeYears(r.i))+' 年'),
        node('small',(r.value==null?'待补全价格':cash(r.value)+(r.mockPrice?' · 待补全价格':''))+' · '+r.n+' 次'+(r.n&&r.value!=null?' · '+cash(r.value/r.n)+'/次':'')));
      if(r.old)detail.firstChild.append(node('span','陪伴超 2 年','usage-vintage'));
      const info=pace.get(r),status=node('small',paceNames[info.group]+' · '+info.note,'pace-status');
      status.dataset.group=info.group;
      const meter=(name,v)=>{
        const el=node('div','','pace-meter');
        el.append(node('span',name),usageBar(v??0),node('span',v==null?'—':usagePct(v)));return el;
      };
      if(info.total)status.title='已过 '+info.elapsed+' / '+info.total+' 个预计适穿日';
      detail.append(meter('使用进度',r.progress),meter('适穿时间',info.time),status,
        node('small',usageStages[usageStage(r.progress)]+' · 预计穿着 '+r.target+' 次'),
        node('small',r.remaining==null?'补充价格后可查看剩余使用潜力':'剩余使用潜力 '+cash(r.remaining)));
      const edit=btn('',()=>{const dlg=$('#editor');api.edit(r.i);dlg.addEventListener('close',()=>{if(board.isConnected)report();},{once:true});},'cost-photo');
      edit.title='编辑买入日期和价格';edit.append(pic(r.i));
      if(r.progress<0.25||info.group===3)detail.append(sellButton(r.i));
      const entry=row(edit,detail);
      if(canRemix&&readyIds.has(r.i.id))entry.append(btn('重新搭配',()=>api.remix(r.i.id),'cost-action'));
      scroll.append(entry);
    }
    if(!list.length)scroll.append(node('p','暂无符合条件的单品。'));
    side.append(scroll,node('small','点击缩略图可编辑买入日期和价格。'));
  }
  function bind(b,...args){
    buttons.push(b);b.onclick=()=>{
      show(b,...args);
      if(side.getBoundingClientRect().top>=main.getBoundingClientRect().bottom-1)side.scrollIntoView({block:'nearest'});
    };
  }
  for(let j=0;j<=4;j++){
    const guide=node('div','','cost-guide');guide.style.top=j*25+'%';
    const tick=v=>v>=10000?Number((v/10000).toFixed(1))+'万':String(v);
    guide.append(node('span',tick(maxBar*(4-j)/4)),node('span',tick(maxLine*(4-j)/4)));chart.append(guide);
  }
  const line=costSvg('svg',{viewBox:'0 0 1200 200',preserveAspectRatio:'none','aria-hidden':true});
  const y=m=>200-200*m.daily/maxLine;
  line.append(costSvg('polyline',{points:months.map((m,j)=>(j*100+50)+','+y(m)).join(' '),fill:'none',stroke:'#34786c','stroke-width':2.4,'vector-effect':'non-scaling-stroke'}));
  months.forEach((m,j)=>{
    const b=btn('',null,'cost-month'),bar=node('i'),dot=node('span','','cost-dot');
    bar.style.height=m.amount/maxBar*100+'%';dot.style.top=y(m)/2+'%';
    if(m.spike)dot.classList.add('spike');
    const info=m.start.slice(0,7)+' · 新增 '+cash(m.amount)+' · 日均 '+cash(m.daily)+(m.spike?' ↑ 飙升':'');
    b.title=info;b.setAttribute('aria-label',info);b.append(bar,node('small',label(m)),dot);
    bind(b,m.start.slice(0,7)+' 置装',m.bought,true,'新增 '+cash(m.amount)+' · 日均 '+cash(m.daily)+(m.spike?' · 成本飙升':''));
    chart.append(b);
  });
  chart.append(line);main.append(chart);
  const gross=total(priced),remaining=priced.reduce((s,r)=>s+r.remaining,0),used=Math.max(0,gross-remaining);
  const ratio=gross?used/gross:0;
  const value=node('div','','usage-value');
  value.append(row(node('strong','衣橱价值利用率'),node('b',gross?usagePct(ratio):'—')),usageBar(ratio),
    row(node('small','已利用 '+(priced.length?cash(used):'—')),node('small','剩余使用潜力 '+(priced.length?cash(remaining):'—'))));
  main.append(value);
  const toggle=row();toggle.classList.add('pace-toggle');
  ['生命周期','利用效率'].forEach((label,j)=>{
    const b=btn(label,()=>switchMode(j),'light');
    b.setAttribute('aria-pressed',mode===j);toggle.append(b);
  });
  main.append(row(toggle,node('small',mode?reportPlace+' · 按适穿天数评估':'按预计穿着次数划分')));
  const health=row();health.classList.add('cost-health');
  health.classList.toggle('pace-active',!!mode);
  const parts=(mode?paceNames:usageStages).map((name,k)=>{
    const subset=rows.filter(r=>(mode?pace.get(r).group:usageStage(r.progress))===k),amount=total(subset);
    if(k>=4&&!subset.length)return null;
    const b=btn('',null,'cost-tile');
    b.append(node('span',name),node('b',subset.length&&!subset.some(r=>r.value!=null)?'—':cash(amount)),
      node('small',subset.length+' 件 · 金额占比 '+(gross?usagePct(amount/gross):'—')));
    if(!mode){
      const range=node('small','使用进度 '+['0–25%','25–50%','50–75%','75%+'][k]);
      range.style.cssText='display:block;margin-top:5px;font-size:11px;line-height:1.5;white-space:normal';
      b.append(range);
    }
    b.dataset.group=k;health.append(b);bind(b,name,subset,true);
    return {b,name,subset};
  }).filter(Boolean);
  const last=months.at(-1);
  const insight=known.length?(peak.amount?label(peak)+'置装金额最高，为 '+cash(peak.amount)+'。':'近 12 个月未记录新购衣物。')+
    '本月日均成本 '+cash(last.daily)+'，'+costChange(last.daily,months.at(-2).daily)+'。':'补充买入日期和价格后即可查看趋势。';
  main.append(health);
  if(mode)main.append(node('small','效率指数 = 使用进度 ÷ 适穿时间进度。观察期和资料不足的单品不评级。金额占比按所选范围计算。'));
  main.append(node('p',insight,'cost-insight'));
  const help=node('details');help.append(node('summary','统计口径 · '+known.length+' / '+rows.length+' 件有日期和价格'),
    node('p',costRule+'红点表示日均成本较上月增加至少 1 元，且涨幅超过 20% 或上月为零。'),
    node('p',wearRule),node('p','单品进度 = 累计穿着次数 ÷ 长期参考次数，最高 100%。初遇期低于 25%，陪伴期从 25% 起，充分利用期从 50% 起，高效利用期从 75% 起。卡片占比按购入金额计算。'),
    node('p','已利用价值 = 各单品买价 × 使用进度后求和。价值利用率 = 已利用价值 ÷ 已知购入总额。剩余使用潜力不代表转售价。缺价单品只计件数，缺日期不计入趋势。'+pricePolicy));
  help.append(node('p','按当前城市的月份季节估算适穿日，不使用历史逐日天气。适穿时间进度 = 买入至今的适穿日数 ÷ 预计寿命内的适穿日数，最高 100%。不足 30 个适穿日为观察期。日期、季节缺失或当地没有适穿月份时暂不评估。'),
    node('p','效率指数从 120% 起为超出预期，80% 起为合理利用，40% 起为利用不足，低于 40% 标为进度滞后。仅按已记录的穿着次数评估，漏记可能低估利用效率。'));
  const missing=rows.filter(r=>!r.i.purchase_date||r.mockPrice);
  if(missing.length){
    const b=btn('补充日期或价格 · '+missing.length+' 件');bind(b,'待补资料',missing,false,'点击单品图片填写真实数据');main.append(b);
  }
  main.append(help);
  const initial=parts.find(p=>p.subset.length)||parts[0];
  show(initial.b,initial.name,initial.subset,true);
  return board;
}

function paybackCurve(r,expanded){
  const {years,annual,first,target,limit}=wearPlan(r.i,r.price),paid=r.n>=target;
  const stage=(r.n/target>=0.75?'🏅 ':'')+usageStages[usageStage(r.n/target)];
  const detail=node('details'),summary=node('summary',stage+' · 成本曲线');
  summary.style.cssText='cursor:pointer;font-weight:600;font-size:12px;margin-top:4px;color:'+(paid?'#287458':'#a3422c');
  detail.append(summary);
  const render=()=>{
    if(!detail.open||detail.children.length>1)return;
    const end=Math.max(target,r.n),x=n=>5+210*Math.sqrt((n-1)/(end-1)),y=n=>r.price?5+73*(1-1/Math.sqrt(n)):78;
    const graph=costSvg('svg',{viewBox:'0 0 220 86',width:'100%',role:'img','aria-label':'单次成本曲线，第 '+first+' 次约 '+cash(r.price/first)+'，第 '+target+' 次约 '+cash(r.price/target)});
    const segment=(a,b,color)=>{
      const steps=Math.min(210,b-a);
      if(steps<=0)return;
      const points=Array.from({length:steps+1},(_,j)=>{
        const n=a+Math.round((b-a)*j/steps);
        return x(n)+','+y(n);
      });
      graph.append(costSvg('polyline',{points:points.join(' '),fill:'none',stroke:color||'var(--brick)','stroke-width':2,'stroke-dasharray':color?'4 3':'none'}));
    };
    segment(1,r.n);
    segment(Math.max(1,r.n),first,'#c48232');
    segment(Math.max(first,r.n),target,'#47836d');
    for(const [n,color] of [[first,'#c48232'],[target,'#47836d']]){
      graph.append(costSvg('line',{x1:0,x2:x(n),y1:y(n),y2:y(n),stroke:color,'stroke-dasharray':'2 4',opacity:0.6}));
      graph.append(costSvg('circle',{cx:x(n),cy:y(n),r:4,fill:color}));
    }
    if(r.n)graph.append(costSvg('circle',{cx:x(r.n),cy:y(r.n),r:3,fill:'var(--brick)'}));
    const near=node('small','● 近期 ≤ '+cash(limit)+'/次 · 第 '+first+' 次约 '+cash(r.price/first));
    const long=node('small','● 长期 '+years+' 年 × 每年 '+annual+' 次 · 约 '+cash(r.price/target)+'/次');
    near.style.color='#93601c';long.style.color='#287458';
    const next=r.n<first?first:Math.min(target,r.n+5);
    const tip=paid?'已经陪伴你 '+r.n+' 次，喜欢就继续穿。':
      r.n?'再穿 '+(next-r.n)+' 次，单次成本约为 '+cash(r.price/next)+'。':'从喜欢的场合开始，慢慢穿出它的价值。';
    detail.append(graph,near,long,
      node('small',tip),node('small','横轴为穿着次数，纵轴为单次成本。平方根刻度，虚线为估算。'));
  };
  detail.ontoggle=render;
  if(expanded){detail.open=true;render();}
  return detail;
}
function cpwTrend(card,items,entries,prices,months){
  const series=months.slice(-6).map(m=>{
    const {counts}=wearStats(entries.filter(e=>e.date<=m.stop));
    const worn=items.filter(i=>counts.has(i.id)&&prices.get(i.id)!=null);
    return worn.length?worn.reduce((s,i)=>s+prices.get(i.id)/counts.get(i.id),0)/worn.length:null;
  });
  const values=series.filter(v=>v!=null);
  if(!values.length)return;
  const low=Math.min(...values),range=Math.max(0.01,Math.max(...values)-low);
  const now=series.at(-1),prev=series.at(-2);
  const change=prev==null?'上月暂无记录':costChange(now,prev);
  const points=series.map((v,j)=>v==null?null:[2+j*20,23-20*(v-low)/range]).filter(Boolean);
  const spark=costSvg('svg',{viewBox:'0 0 104 26',width:'100%',height:26,role:'img','aria-label':'近半年平均单次成本 '+series.map(v=>v==null?'无记录':cash(v)).join('、')});
  spark.append(costSvg('polyline',{points:points.join(' '),fill:'none',stroke:'var(--brick)','stroke-width':2,'stroke-linejoin':'round'}));
  for(const [cx,cy] of points)spark.append(costSvg('circle',{cx,cy,r:1.7,fill:'var(--brick)'}));
  const hint=node('small','● '+change);
  hint.style.color=change.includes('下降')?'#288265':change.includes('上升')?'#bf4839':'#986643';
  card.append(spark,hint);
  const trend=change.includes('下降')?'平均每次穿着更省钱了。':change.includes('上升')?'单次成本升高，优先复穿高成本单品。':'';
  if(trend)card.append(node('small',trend));
}
function summaryCards(items,entries,prices,balance,spending){
  const now=new Date(),end=today();
  const start=new Date(now);start.setDate(start.getDate()-89);
  const recent=wearStats(entries.filter(e=>e.date>=iso(start)&&e.date<=end)).counts;
  const {counts,last}=wearStats(entries.filter(e=>e.date<=end));
  const eligible=items.filter(i=>i.availability!=='retired'&&seasons(i).includes(reportSeason));
  const unrecorded=eligible.filter(i=>!last.has(i.id)).length;
  const used=eligible.filter(i=>recent.has(i.id)).length;
  const costs=items.filter(i=>counts.has(i.id)&&prices.get(i.id)!=null).map(i=>[i.name,prices.get(i.id)/counts.get(i.id),i.id]).sort((a,b)=>a[1]-b[1]);
  const idle=items.filter(i=>seasonalIdle(i,(Date.parse(end)-Date.parse(last.get(i.id)))/86400000));
  const total=list=>list.length&&!list.some(i=>prices.get(i.id)!=null)?'—':cash(list.reduce((n,i)=>n+prices.get(i.id),0));
  const events=read('yixu-stock-events').filter(e=>e.month===end.slice(0,7));
  const changes=k=>new Set(events.filter(e=>e.kind===k).map(e=>e.id)).size;
  const cards=metrics([
    ['衣橱总件数',items.length+' 件'],
    ['当季利用率',eligible.length?Math.round(100*used/eligible.length)+'%':'—'],
    ['平均单次成本',costs.length?cash(costs.reduce((v,x)=>v+x[1],0)/costs.length):'—'],
    ['当季闲置 · '+reportSeason+'季',idle.length+' 件'],
    ['品类平衡指数',balance.score+' 分'],
    ['本月新增 / 淘汰','+'+changes('add')+' / −'+changes('out')]
  ]);
  cards.classList.add('report-kpis');
  cpwTrend(cards.children[2],items,entries,prices,spending.months);
  const high=costs.at(-1);
  if(high&&Date.parse(end)-Date.parse(last.get(high[2]))>30*86400000)high[0]+='（超30天未穿）';
  const lines=[['总估值 '+total(items)],[reportSeason+'季 '+used+' / '+eligible.length+' 件 · 近90天'],high?['最高 '+high[0]+' '+cash(high[1])]:['暂无穿着记录'],['超 '+idleDays+' 天未穿 · '+total(idle),unrecorded?'另有 '+unrecorded+' 件暂无穿着记录':'当季单品均有穿着记录'],[balance.score===100?'各项均衡':'可改善 · '+balance.weakest],['本机 · 自 2026.12.13 起']];
  [...cards.children].forEach((el,j)=>lines[j].forEach(text=>el.append(node('small',text))));
  cards.children[0].after(costMetric(spending));
  return cards;
}

let reportSeason=seasonOf(new Date().getMonth());
function reportLocation(onChange){
  const regions=api.regionalCities;
  const saved=localStorage.getItem('yixu-report-city')||api.getProfile()?.fields?.city?.value||$('#city')?.value||'南京';
  const name=String(saved).trim().replace(/市$/,'');
  const province=select(Object.keys(regions)),city=select([]);
  province.value=Object.keys(regions).find(p=>regions[p].includes(name))||'江苏';
  province.setAttribute('aria-label','报告省份');city.setAttribute('aria-label','报告城市');
  const status=node('small');status.setAttribute('role','status');
  const group=row(node('strong','所在城市'),province,city,status);group.classList.add('report-city');
  let seq=0;
  function fill(){
    city.replaceChildren(...regions[province.value].map(c=>new Option(c,c)));
  }
  async function load(){
    const request=++seq,place=city.value,m=new Date().getMonth();
    reportPlace=place;cityMonths=seasonCalendar(place,province.value,undefined);
    const fallback=cityMonths[m];
    reportSeason=fallback;status.textContent=fallback+'季 · 正在更新天气';
    onChange();
    try{
      const response=await fetch('/api/weather?city='+encodeURIComponent(place),{signal:AbortSignal.timeout(12000)});
      const w=await response.json();
      const degrees=Number.isFinite(w.temperatureMax)&&Number.isFinite(w.temperatureMin)?(w.temperatureMax+w.temperatureMin)/2:w.temperature;
      if(!response.ok||!Number.isFinite(degrees))throw Error();
      if(request!==seq||!group.isConnected)return;
      cityMonths=seasonCalendar(place,province.value,w.latitude);
      reportSeason=degrees<10?'冬':degrees>=22?'夏':m>=1&&m<=6?'春':'秋';
      status.textContent=reportSeason+'季适穿 · '+Number(degrees.toFixed(1))+'°C'+(w.stale?' · 天气缓存':'');
    }catch{
      if(request!==seq||!group.isConnected)return;
      status.textContent=fallback+'季 · 天气不可用，按城市分区估算';
    }
    onChange();
  }
  fill();if(regions[province.value].includes(name))city.value=name;
  city.onchange=()=>{localStorage.setItem('yixu-report-city',city.value);load();};
  province.onchange=()=>{fill();city.onchange();};
  return {group,load};
}

function balanceIndex(items){
  const active=items.filter(i=>i.availability!=='retired');
  const tops=active.filter(i=>i.category==='top'),bottoms=active.filter(i=>i.category==='bottom');
  const t=tops.length,b=bottoms.length,outer=active.filter(i=>i.category==='outerwear').length;
  const skirts=bottoms.filter(i=>/裙/.test(i.name)).length,pants=b-skirts;
  const knits=tops.filter(i=>/毛衣|针织|羊绒|knit/i.test(i.name)).length;
  const tags=new Map(active.map(i=>[i,seasons(i)]));
  let pairs=0;
  for(const top of tops)for(const bottom of bottoms){
    const a=tags.get(top),z=tags.get(bottom);
    if(a.length&&z.length&&!a.some(s=>z.includes(s)))continue;
    if(outfitCompatibility([top,bottom]).total>=60)pairs++;
  }
  const avg=b?pairs/b:0;
  const fit=(x,y)=>x&&y?Math.min(x/y,y/x):0;
  const ratio=.5*fit(t,2*b)+.5*Math.min(1,avg/2);
  const coverage=[outer,t,pants,skirts].filter(Boolean).length/4;
  const detail=.5*coverage+.5*fit(t,3*outer);
  const text=i=>[i.name,i.occasions,i.ai_tags?.occasions,i.styles,i.ai_tags?.styles].flat().join(' ');
  const office=active.filter(i=>/office|workwear|business|通勤|职场|商务|西装|西裤/i.test(text(i))).length;
  const casual=active.filter(i=>/casual|weekend|sport|日常|休闲|运动|出游|牛仔/i.test(text(i))).length;
  const preference=String(api.getProfile()?.fields?.occasion?.value||'');
  const work=/通勤|职场|商务|office/i.test(preference),leisure=/休闲|运动|校园|日常|casual/i.test(preference);
  const target=work===leisure ? 0.5 : work ? 0.7 : 0.3;
  const share=office/(office+casual||1);
  const scene=office+casual?Math.min(share/target,(1-share)/(1-target)):0;
  const parts=[ratio,detail,scene].map(n=>Math.round(n*100));
  const score=Math.round(parts[0]*.34+parts[1]*.33+parts[2]*.33);
  const weakest=['搭配比例','细分类别','场景覆盖'][parts.indexOf(Math.min(...parts))];
  return {score,weakest,lines:[
    '搭配比例 · 34% · '+parts[0]+' 分｜上装 '+t+' 件，下装 '+b+' 件。每件下装平均可搭 '+avg.toFixed(1)+' 件上装。数量比接近 2∶1 的程度与平均可搭数各占一半，平均 2 件得满分。季节明确时需有交集，搭配引擎相容分至少 60。',
    '细分类别 · 33% · '+parts[1]+' 分｜外套 '+outer+'、内搭 '+t+'（含针织 '+knits+'）、裤装 '+pants+'、裙装 '+skirts+'。四类覆盖率与内搭对外套接近 3∶1 的程度各占一半。',
    '场景覆盖 · 33% · '+parts[2]+' 分｜通勤 '+office+' 件，休闲 '+casual+' 件。按名称和标签识别，可兼属两类。按个人档案常用场合，目标通勤占比 '+Math.round(target*100)+'%，按两类中达标较低的一项评分。',
    '以上为产品参考值，基于全年未停用衣物。比例接近度取实际比值与目标比值中较小者除以较大者。'
  ]};
}
