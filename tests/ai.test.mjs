import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {randomUUID} from 'node:crypto';

test('public AI handles tagged items, isolated images and ranking without a real provider',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'esuite-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  process.env.STATE_DIRECTORY=dir;
  process.env.BAILIAN_API_KEY=randomUUID();
  process.env.BAILIAN_WORKSPACE_ID='test';
  const {trialAI}=await import('../ai.mjs');
  const send=async(name,data,site='same-origin')=>{
    const req=Readable.from([Buffer.from(JSON.stringify(data))]);
    Object.assign(req,{method:'POST',headers:{'content-type':'application/json','sec-fetch-site':site},socket:{remoteAddress:randomUUID()}});
    const res={writeHead(code){this.status=code},end(s){this.json=JSON.parse(s)}};
    await trialAI(req,res,name);
    return res;
  };
  const image='data:image/png;base64,iVBORw0KGgo=';
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url==='https://example.org/result')return new Response(Buffer.from('89504e470d0a1a0a','hex'));
    const body=JSON.parse(options.body);
    calls.push(body);
    if(body.input)return Response.json({output:{results:[{url:'https://example.org/result'}]}});
    const content=body.messages.length===1?'{"category":"top","colors":["白色"]}':'{"ranking":[{"id":"a","score":88,"reason":"简洁"}]}';
    return Response.json({choices:[{message:{content}}]});
  });
  assert.equal((await send('garment-tags',{image},'cross-site')).status,403);
  assert.equal((await send('garment-flatlay',{image:'https://example.org/input'})).status,400);
  assert.equal((await send('unknown',{})).status,404);
  assert.equal(calls.length,0);
  assert.equal((await send('garment-flatlay',{image})).json.imageUrl,image);
  assert.equal((await send('custom-try-on',{image})).json.imageUrl,image);
  assert.equal(calls[1].input.messages[0].content.length,3);
  assert.equal((await send('garment-tags',{image})).json.tags.category,'top');
  assert.equal((await send('outfit-ranking',{sceneName:'日常',degrees:15,outfits:[{id:'a',pieces:[]}]})).json.ranking[0].score,88);
  assert.equal((await send('closet-report',{count:37})).status,200);
});
