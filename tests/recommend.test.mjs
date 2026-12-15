import test from 'node:test';
import assert from 'node:assert/strict';
import { outfitCompatibility, recommendOutfits } from '../packages/domain/recommend.js';

const snapshot = { chest: 90, shoulder: 40, waist: 70, hip: 95 };
const items = [
  { id: 'top-ok', name: '合身上衣', category: 'top', availability: 'available', measurements: { chest: 100, shoulder: 42 }, occasions: ['office'], warmth: 2 },
  { id: 'top-tight', name: '紧上衣', category: 'top', availability: 'available', measurements: { chest: 91, shoulder: 39 }, occasions: ['office'], warmth: 2 },
  { id: 'bottom-ok', name: '合身下装', category: 'bottom', availability: 'available', measurements: { waist: 76, hip: 104 }, occasions: ['office'], warmth: 2 },
  { id: 'shoes-ok', name: '鞋履', category: 'shoes', availability: 'available', measurements: {}, occasions: ['office'], warmth: 1 }
];

test('推荐不包含已不合身的衣物', () => {
  const result = recommendOutfits({ items, snapshot, sceneName: '办公室通勤', degrees: 22 });
  assert.equal(result.outfits.length, 1);
  assert.deepEqual(result.outfits[0].pieces.map(piece => piece.id), ['top-ok', 'bottom-ok', 'shoes-ok']);
  assert.deepEqual(result.excludedTight, ['top-tight']);
});

test('城市天气会进入推荐理由并采用体感温度', () => {
  const result = recommendOutfits({
    items,
    snapshot,
    sceneName: '办公室通勤',
    degrees: 28,
    weather: { city: '南京', temperature: 16, apparentTemperature: 12, rainProbability: 70, precipitation: 0, windSpeed: 18 }
  });
  assert.equal(result.model, '标签相似度 + 天气硬约束 v3');
  assert.equal(result.weather.isRainy, true);
  assert.match(result.outfits[0].reason, /南京体感 12°C，降水概率 70%/);
  assert.match(result.outfits[0].reason, /建议带伞/);
});

test('标签相似度会偏好共同风格与中性色协调的单品', () => {
  const coordinated = outfitCompatibility([
    { ai_tags: { styles: ['简约', '通勤'], colors: ['黑色'], material: '羊毛混纺' } },
    { ai_tags: { styles: ['简约', '通勤'], colors: ['灰色'], material: '羊毛混纺' } }
  ]);
  const mixed = outfitCompatibility([
    { ai_tags: { styles: ['甜美'], colors: ['黄色'], material: '亚麻' } },
    { ai_tags: { styles: ['机能风'], colors: ['蓝色'], material: '尼龙' } }
  ]);
  assert.ok(coordinated.total > mixed.total);
  assert.ok(coordinated.total <= 100 && mixed.total >= 0);
  assert.ok(coordinated.style > 0);
});

test('运动下装与高跟鞋会被风格关系规则明显降分', () => {
  const base = [
    { id: 'sport-top', name: '运动上衣', category: 'top', availability: 'available', measurements: { chest: 105, shoulder: 43 }, occasions: ['casual'], warmth: 1, ai_tags: { styles: ['运动休闲'], colors: ['黑色'], weather: { min_temp: 15, max_temp: 30 } } },
    { id: 'sport-bottom', name: '运动裤', category: 'bottom', availability: 'available', measurements: { waist: 78, hip: 105 }, occasions: ['casual'], warmth: 1, ai_tags: { styles: ['运动休闲'], colors: ['黑色'], weather: { min_temp: 15, max_temp: 30 } } },
    { id: 'sport-shoes', name: '白色运动鞋', category: 'shoes', availability: 'available', measurements: {}, occasions: ['casual'], warmth: 1, ai_tags: { styles: ['运动'], colors: ['白色'], weather: { min_temp: 15, max_temp: 30 } } },
    { id: 'heels', name: '黑色高跟鞋', category: 'shoes', availability: 'available', measurements: {}, occasions: ['casual'], warmth: 1, ai_tags: { styles: ['优雅'], colors: ['黑色'], weather: { min_temp: 15, max_temp: 30 } } }
  ];
  const good = recommendOutfits({ items: base.filter(item => item.id !== 'heels'), snapshot, sceneName: '日常休闲', degrees: 24 }).outfits[0].compatibility.total;
  const bad = recommendOutfits({ items: [...base.filter(item => item.id !== 'sport-shoes'), base.find(item => item.id === 'heels')], snapshot, sceneName: '日常休闲', degrees: 24 }).outfits[0].compatibility.total;
  assert.ok(good > bad);
});

test('雨天优先已标记雨天适配的鞋履，并提示缺少防水鞋', () => {
  const rainItems = [
    { id: 'rain-top', name: '保暖上衣', category: 'top', availability: 'available', measurements: { chest: 102, shoulder: 42 }, occasions: ['casual'], warmth: 4, weather: { min_temp: 5, max_temp: 16 } },
    { id: 'rain-bottom', name: '长裤', category: 'bottom', availability: 'available', measurements: { waist: 78, hip: 105 }, occasions: ['casual'], warmth: 3, weather: { min_temp: 4, max_temp: 18 } },
    { id: 'rain-shoes-bad', name: '帆布鞋', category: 'shoes', availability: 'available', measurements: {}, occasions: ['casual'], warmth: 1, weather: { rain_ready: false } },
    { id: 'rain-shoes-good', name: '防水短靴', category: 'shoes', availability: 'available', measurements: {}, occasions: ['casual'], warmth: 3, weather: { rain_ready: true } }
  ];
  const result = recommendOutfits({ items: rainItems, snapshot, sceneName: '日常休闲', degrees: 10, weather: { city: '南京', apparentTemperature: 10, rainProbability: 85, precipitation: 0 } });
  assert.ok(result.outfits[0].pieces.some(piece => piece.id === 'rain-shoes-good'));
  assert.equal(result.alerts.some(alert => alert.includes('防水')), false);
});

test('冬季短袖上衣不进入候选，即使搭配外套', () => {
  const winterItems = [
    { id: 'short-sleeve', name: '白色短袖 T 恤', category: 'top', availability: 'available', measurements: { chest: 104, shoulder: 43 }, occasions: ['casual'], warmth: 1, weather: { min_temp: 12, max_temp: 30 } },
    { id: 'warm-knit', name: '羊毛长袖针织衫', category: 'top', availability: 'available', measurements: { chest: 104, shoulder: 43 }, occasions: ['casual'], warmth: 4, weather: { min_temp: -2, max_temp: 15 } },
    { id: 'winter-pants', name: '加绒长裤', category: 'bottom', availability: 'available', measurements: { waist: 78, hip: 105 }, occasions: ['casual'], warmth: 4, weather: { min_temp: -5, max_temp: 12 } },
    { id: 'winter-boots', name: '防雨短靴', category: 'shoes', availability: 'available', measurements: {}, occasions: ['casual'], warmth: 3, weather: { min_temp: -5, max_temp: 15, rain_ready: true } },
    { id: 'winter-coat', name: '羊毛大衣', category: 'outerwear', availability: 'available', measurements: { chest: 116, shoulder: 46 }, occasions: ['casual'], warmth: 5, weather: { min_temp: -8, max_temp: 10 } }
  ];
  const result = recommendOutfits({ items: winterItems, snapshot, sceneName: '日常休闲', degrees: 8 });
  assert.ok(result.outfits.length > 0);
  assert.equal(result.outfits.some(outfit => outfit.pieces.some(piece => piece.id === 'short-sleeve')), false);
  assert.ok(result.outfits[0].pieces.some(piece => piece.id === 'warm-knit'));
});

test('高温天气排除针织与保暖外层，只保留轻薄夏装', () => {
  const hotItems = [
    { id: 'hot-tee', name: '白色短袖 T 恤', category: 'top', availability: 'available', measurements: { chest: 104, shoulder: 43 }, occasions: ['casual'], warmth: 1, weather: { min_temp: 22, max_temp: 36, breathable: true } },
    { id: 'hot-knit', name: '羊毛长袖针织衫', category: 'top', availability: 'available', measurements: { chest: 104, shoulder: 43 }, occasions: ['casual'], warmth: 4, weather: { min_temp: 5, max_temp: 20 } },
    { id: 'hot-bottom', name: '亚麻直筒裤', category: 'bottom', availability: 'available', measurements: { waist: 78, hip: 105 }, occasions: ['casual'], warmth: 1, weather: { min_temp: 20, max_temp: 35, breathable: true } },
    { id: 'hot-shoes', name: '透气乐福鞋', category: 'shoes', availability: 'available', measurements: {}, occasions: ['casual'], warmth: 1, weather: { min_temp: 18, max_temp: 35 } },
    { id: 'hot-coat', name: '羊毛大衣', category: 'outerwear', availability: 'available', measurements: { chest: 116, shoulder: 46 }, occasions: ['casual'], warmth: 5, weather: { min_temp: -5, max_temp: 12 } }
  ];
  const result = recommendOutfits({ items: hotItems, snapshot, sceneName: '日常休闲', degrees: 31 });
  assert.ok(result.outfits.length > 0);
  assert.equal(result.outfits.some(outfit => outfit.pieces.some(piece => piece.id === 'hot-knit' || piece.id === 'hot-coat')), false);
  assert.ok(result.outfits[0].pieces.some(piece => piece.id === 'hot-tee'));
});

test('低温拒绝露跟鞋且不会将两件针织叠穿，名称区分实际单品', () => {
  const wardrobe = [
    { id: 'knit', name: '羊毛针织衫', category: 'top', warmth: 4 },
    { id: 'shirt', name: '长袖衬衫', category: 'top', warmth: 3 },
    { id: 'cardigan', name: '针织开衫', category: 'outerwear', warmth: 4 },
    { id: 'coat', name: '羊毛大衣', category: 'outerwear', warmth: 5 },
    { id: 'pants', name: '长裤', category: 'bottom', warmth: 4 },
    { id: 'boots', name: '短靴', category: 'shoes', warmth: 4 },
    ...['露跟鞋', '后空高跟鞋', '穆勒鞋', 'slingback heels', '凉鞋'].map((name, i) => ({id: 'open-'+i, name, category: 'shoes', warmth: 4}))
  ].map(item => ({ ...item, availability: 'available', measurements: {}, occasions: ['casual'] }));
  const result = recommendOutfits({items: wardrobe, snapshot, sceneName: '日常休闲', degrees: 8});
  assert.ok(result.outfits.length > 1);
  for (const outfit of result.outfits) {
    const ids = outfit.pieces.map(piece => piece.id);
    assert.ok(!ids.some(id => id.startsWith('open-')));
    assert.ok(!(ids.includes('knit') && ids.includes('cardigan')));
  }
  assert.ok(result.outfits.some(outfit => outfit.pieces.some(piece => piece.id === 'cardigan')));
  assert.equal(new Set(result.outfits.map(outfit => outfit.title)).size, result.outfits.length);
  const warm = recommendOutfits({items: wardrobe.filter(item => item.id !== 'boots'), snapshot, sceneName: '日常休闲', degrees: 20});
  assert.ok(warm.outfits.some(outfit => outfit.pieces.some(piece => piece.id.startsWith('open-'))));
});

test('约会与晚宴独立于出游评分，旧通勤名称兼容', () => {
  const wardrobe = items.filter(item => item.id !== 'top-tight').map(item => ({...item, occasions: ['formal']}));
  const run = sceneName => recommendOutfits({items: wardrobe, snapshot, sceneName, degrees: 22}).outfits[0].breakdown.scene;
  assert.equal(run('晚宴'),20);
  assert.equal(run('出游'),0);
  assert.equal(run('约会'),0);
  const dateItems=wardrobe.map(item=>({...item,occasions:['date']}));
  assert.equal(recommendOutfits({items:dateItems,snapshot,sceneName:'约会',degrees:22}).outfits[0].breakdown.scene,20);
  assert.equal(run('通勤'),run('办公室通勤'));
});

import { analyze } from '../frontend/insights.js';

test('锁定排名靠后的上衣或包袋，切换场合仍保留', () => {
  const closet = [...items,...Array.from({length:9},(_,i)=>({...items[0],id:'copy'+i})),
    {id:'bag',category:'bag',name:'手袋',availability:'available'}];
  for (const lockedId of ['copy8','bag']) for (const sceneName of ['日常','通勤','约会','出游','晚宴']) {
    const result = recommendOutfits({items:closet, snapshot, degrees:20, sceneName, lockedId});
    assert.ok(result.outfits.length);
    assert.ok(result.outfits.every(o=>o.pieces.some(p=>p.id===lockedId)));
  }
});
test('锁定时不能绕过温度、合身、可穿状态筛选', () => {
  const closet = [...items,{...items[0],id:'wash',availability:'washing'}, {...items[3],id:'summer',name:'露跟凉鞋'}];
  for (const lockedId of ['wash','top-tight','summer','missing']) {
    assert.equal(recommendOutfits({items:closet,snapshot,degrees:8,sceneName:'日常',lockedId}).outfits.length,0);
  }
});
test('收藏统计忽略顺序、重复及已删除衣物组合', () => {
  const look = (...pieces)=>({outfit:{pieces}});
  const report = analyze(items,()=>({level:'fit'}),[look(items[0],items[2]),look(items[2],items[0]),look({id:'deleted'},items[0])]);
  assert.equal(report.savedCount,1);
  assert.equal(report.frequency.get(items[0].id),1);
  assert.deepEqual(analyze([],()=>{},[]).categories,[]);
});

import { seasons, wearStats, mergeDiary } from '../frontend/insights.js';
test('季节标签优先并允许跨季，未标注不计入',()=>{
  assert.deepEqual(seasons({ai_tags:{seasons:['春秋']},warmth:5}),['春','秋']);
  assert.deepEqual(seasons({weather:{min_temp:22,max_temp:30}}),['夏']);
  assert.deepEqual(seasons({}),[]);
});
test('补录合并去重，穿着次数与最后日期独立于顺序',()=>{
  const a={id:'a',scene:'通勤',date:'2026-12-12',pieces:[items[0],items[2]]};
  const b={...a,id:'b',date:'2026-11-01'};
  const entries=mergeDiary([a],[b,{...a,id:'c',pieces:[items[2],items[0]]}],'2026-12-13');
  assert.equal(entries.length,2);
  const {counts,last}=wearStats(entries);
  assert.equal(counts.get(items[0].id),2);
  assert.equal(last.get(items[0].id),a.date);
  assert.throws(()=>mergeDiary([],[{...a,date:'2026-02-30'}],'2026-12-13'));
  assert.throws(()=>mergeDiary([],[{...a,date:'2026-12-14'}],'2026-12-13'));
});

