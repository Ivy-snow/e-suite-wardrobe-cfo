function group(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  return [...counts].sort((a,b) => b[1] - a[1]);
}

export function analyze(items, evaluation, saved) {
  const ready = items.filter(item => item.availability === 'available' && evaluation(item).level !== 'tight');
  const colors = items.map(item => item.ai_tags?.colors?.[0] || item.colors?.[0] || '未标注');
  const warmth = items.map(item => {
    const n = Number(item.ai_tags?.warmth ?? item.warmth);
    return n >= 4 ? '厚实' : n >= 3 ? '适中' : n >= 1 ? '轻薄' : '未标注';
  });
  const looks = new Map();
  const ids = new Set(items.map(item => item.id));
  for (const entry of Array.isArray(saved) ? saved : []) {
    const pieces = entry?.outfit?.pieces;
    if (!Array.isArray(pieces) || !pieces.length || !pieces.every(piece => ids.has(piece?.id))) continue;
    const keys = [...new Set(pieces.map(piece => piece.id))].sort();
    looks.set(JSON.stringify(keys), keys);
  }
  const frequency = new Map(group([...looks.values()].flat()));
  return {ready, categories:group(items.map(item => item.category)), colors:group(colors),
    warmth:group(warmth), savedCount:looks.size, frequency};
}


export function seasons(item) {
  if (Array.isArray(item.wear_seasons) && item.wear_seasons.length) return item.wear_seasons;
  const tags = String(item.ai_tags?.seasons || item.seasons || item.season || '').toLowerCase();
  const names = ['春','夏','秋','冬'];
  if (/四季|全年|all.year/.test(tags)) return names;
  const explicit = names.filter((name,i)=>tags.includes(name) || tags.includes(['spring','summer','autumn','winter'][i]) || (i===2 && tags.includes('fall')));
  if (explicit.length) return explicit;
  const w = {...item.ai_tags?.weather,...item.weather};
  if (Number.isFinite(w.min_temp) && Number.isFinite(w.max_temp))
    return names.filter((_,i)=>[16,28,18,5][i]>=w.min_temp && [16,28,18,5][i]<=w.max_temp);
  const warmth = Number(item.ai_tags?.warmth ?? item.warmth);
  if (!warmth) {
    if (/短袖|短裤|凉鞋|沙滩鞋/.test(item.name)) return ['夏'];
    if (/羽绒|厚外套|加绒/.test(item.name)) return ['冬'];
    if (/短靴|羊毛|针织衫/.test(item.name)) return ['秋','冬'];
    if (/卫衣|开衫|薄外套|风衣|长袖|衬衫|西装外套/.test(item.name)) return ['春','秋'];
  }
  return [[],['夏'],['春','夏','秋'],['春','秋'],['秋','冬'],['冬']][warmth] || [];
}

export function wearStats(entries) {
  const counts = new Map(), last = new Map();
  for (const entry of entries) for (const id of new Set(entry.pieces.map(p=>p.id))) {
    counts.set(id,(counts.get(id)||0)+1);
    if (!last.has(id) || entry.date > last.get(id)) last.set(id,entry.date);
  }
  return {counts,last};
}
export function sameWear(a,b) {
  return a.date===b.date && a.scene===b.scene && a.pieces.length===b.pieces.length &&
    a.pieces.every(piece=>b.pieces.some(other=>other.id===piece.id));
}


export function mergeDiary(existing, incoming, today) {
  if(!Array.isArray(incoming)) throw Error('穿搭记录格式错误');
  const result=[...existing];
  for(const e of incoming) {
    if(!e || typeof e.date!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) ||
       !Number.isFinite(Date.parse(e.date)) || new Date(e.date).toISOString().slice(0,10)!==e.date ||
       e.date>today || e.date<'1900-01-01' || typeof e.scene!=='string' || !Array.isArray(e.pieces) ||
       !e.pieces.length || e.pieces.some(p=>typeof p?.id!=='string'||typeof p.name!=='string') ||
       new Set(e.pieces.map(p=>p.id)).size!==e.pieces.length) throw Error('穿搭记录日期或单品无效');
    if(result.some(x=>x.id===e.id || sameWear(x,e))) continue;
    result.push({id:String(e.id||Math.random()),date:e.date,scene:e.scene,note:String(e.note||'').slice(0,120),pieces:e.pieces.map(({id,name})=>({id,name}))});
  }
  return result;
}

