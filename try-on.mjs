import {PNG} from 'pngjs';
import {readFile,writeFile,mkdir,rename,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('.',import.meta.url));
const catalog=JSON.parse(await readFile(path.join(root,'data/demo/full-demo.json'),'utf8')).items;
const cache=process.env.STATE_DIRECTORY || path.join(root,'storage');
const pending=new Map(), recent=new Map();
const url='https://dashscope.aliyuncs.com/api/v1/';
const key=process.env.BAILIAN_API_KEY || process.env.DASHSCOPE_API_KEY;
const daily=Number(process.env.TRIAL_DAILY_LIMIT || 10);
const reply=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};

export function validateLook(ids){
  if(!Array.isArray(ids)||ids.length<2||ids.length>5)return null;
  const items=ids.map(id=>catalog.find(i=>i.id===id));
  if(items.some(i=>!i||i.availability==='retired'||i.availability==='washing'))return null;
  const categories=new Set(items.map(i=>i.category));
  if(categories.size!==items.length||!categories.has('shoes'))return null;
  if(categories.has('dress') ? (categories.has('top')||categories.has('bottom')) : !(categories.has('top')&&categories.has('bottom')))return null;
  return items.sort((a,b)=>a.id.localeCompare(b.id));
}

// Only process bundled product photos, never a visitor-provided URL or prompt.
async function board(items){
  const tile=480, cols=items.length>4?3:2;
  const sheet=new PNG({width:cols*tile,height:tile*Math.ceil(items.length/cols)});
  sheet.data.fill(255);
  for(const [index,item] of items.entries()){
    const src=PNG.sync.read(await readFile(path.join(root,item.image_path)));
    const scale=(tile-20)/Math.max(src.width,src.height);
    const w=Math.round(src.width*scale),h=Math.round(src.height*scale);
    const x0=(index%cols)*tile+Math.floor((tile-w)/2);
    const y0=Math.floor(index/cols)*tile+Math.floor((tile-h)/2);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const from=(Math.floor(y/scale)*src.width+Math.floor(x/scale))*4;
      const to=((y+y0)*sheet.width+x+x0)*4;
      for(let c=0;c<3;c++)sheet.data[to+c]=255-Math.round((255-src.data[from+c])*src.data[from+3]/255);
    }
  }
  return PNG.sync.write(sheet);
}

async function provider(route,body){
  const r=await fetch(url+route,{method:body?'POST':'GET',redirect:'error',
    headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json','X-DashScope-Async':'enable'}:{})},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(body?90000:15000)});
  if(!r.ok)throw Error('provider '+r.status);
  return (await r.json()).output;
}
async function generate(items,file){
  const image=b=>({image:'data:image/png;base64,'+b.toString('base64')});
  const person=image(await readFile(path.join(root,'assets/demo/look-001.png')));
  const clothes=image(await board(items));
  const text='图一是全身模特，图二是搭配参考板。请让图一模特完整穿上图二的'+items.map(i=>i.name).join('、')+'。保持人物、比例、发型、站姿、光线和浅灰背景，准确还原每件衣物的颜色、版型、材质和鞋型，外套完整覆盖双臂。竖版正面全身电商棚拍，头脚完整，只有一人，无拼图、无文字。';
  let out=await provider('services/aigc/image-generation/generation',{model:'qwen-image-3.0',input:{messages:[{role:'user',content:[person,clothes,{text}]}]},parameters:{prompt_extend:true,watermark:false}});
  const task=out?.task_id;
  for(let n=0;task&&n<60&&out.task_status!=='SUCCEEDED';n++){
    if(['FAILED','CANCELED','UNKNOWN'].includes(out.task_status))throw Error('generation failed');
    await new Promise(done=>setTimeout(done,2000));
    out=await provider('tasks/'+encodeURIComponent(task));
  }
  const src=out?.results?.[0]?.url||out?.results?.[0]?.image_url||out?.choices?.[0]?.message?.content?.find(p=>p.image)?.image||out?.image_url;
  if(!src?.startsWith('https://'))throw Error('no image');
  const r=await fetch(src,{signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error('download');
  const data=Buffer.from(await r.arrayBuffer());
  if(!(data.readUInt32BE(0)===0x89504e47||data.readUInt16BE(0)===0xffd8))throw Error('invalid image');
  await writeFile(file+'.part',data);
  await rename(file+'.part',file);
}

async function run(items,file,ip){
  await mkdir(cache,{recursive:true});
  const now=Date.now(), day=new Date(now+28800000).toISOString().slice(0,10);
  for(const [addr,at] of recent)if(now-at>=30000)recent.delete(addr);
  if(recent.has(ip))return '请稍等 30 秒再试。';
  const counter=path.join(cache,day+'.count');
  const used=Number(await readFile(counter,'utf8').catch(e=>{if(e.code==='ENOENT')return '0';throw e}));
  if(!(used<daily))return '今日新试穿额度已用完，已生成的搭配仍可查看。';
  recent.set(ip,now);
  await writeFile(counter,String(used+1));
  await generate(items,file);
}

export async function tryOn(req,res,route){
  try{
    const match=/^\/try-on\/([0-9a-f]{64})$/.exec(route);
    if(match&&req.method==='GET'){
      const data=await readFile(path.join(cache,match[1]+'.img'));
      res.writeHead(200,{'Content-Type':data[0]===137?'image/png':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=86400'});
      return res.end(data);
    }
    if(route!=='/api/try-on'||req.method!=='POST')return reply(res,405,{});
    if(req.headers['content-type']!=='application/json'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return reply(res,403,{});
    let body='';
    for await(const chunk of req){body+=chunk;if(body.length>1024)return reply(res,413,{})}
    let items;
    try{items=validateLook(JSON.parse(body).ids)}catch{}
    if(!items)return reply(res,400,{error:'在线试穿只支持演示衣柜中的完整搭配。'});
    const id=createHash('sha256').update(JSON.stringify(items.map(i=>i.id))).digest('hex');
    const file=path.join(cache,id+'.img'), imageUrl='/try-on/'+id;
    if(await stat(file).catch(()=>null))return reply(res,200,{imageUrl});
    if(!key)return reply(res,503,{error:'当前服务未启用在线生成。'});
    if(!pending.has(id)){
      if(pending.size)return reply(res,429,{error:'另一套搭配正在试穿，请稍后再试。'});
      pending.set(id,run(items,file,req.socket.remoteAddress).finally(()=>pending.delete(id)));
    }
    const error=await pending.get(id);
    return error?reply(res,429,{error}):reply(res,200,{imageUrl});
  }catch(e){
    if(e.code==='ENOENT')return reply(res,404,{});
    console.warn('Try-on failed',e.name);
    return reply(res,502,{error:'试穿生成暂时失败，请稍后重试。'});
  }
}
