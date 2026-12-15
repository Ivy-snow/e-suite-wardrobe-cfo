import { evaluateFit } from './fit.js';

const CATEGORY_LABELS = { top: '上衣', bottom: '下装', outerwear: '外套', shoes: '鞋履', dress: '连衣裙', bag: '包袋', legwear: '打底袜' };
const SCENE_IDS = { '日常': 'casual', '通勤': 'office', '约会': 'date', '出游': 'weekend', '晚宴': 'formal', '日常休闲': 'casual', '办公室通勤': 'office', '约会聚餐': 'date', '周末出游': 'weekend', '旅行出游': 'weekend' };

function sceneMatch(item, scene) {
  if ((item.occasions || []).includes(scene)) return true;
  const text = garmentText(item);
  if (scene === 'date') return /约会|温柔|浪漫|优雅|法式|浪漫|date|romantic/.test(text);
  if (scene === 'formal') return !/运动|沙滩|休闲|sport|casual/.test(text) && /晚宴|礼服|缎面|丝绒|高跟|正装|formal|evening/.test(text);
  return false;
}

// 这不是把图片直接做向量的黑盒模型，而是基于 Qwen-VL 已产出的结构化标签
// 做可解释的“标签相似度”。后续可把这里的标签向量替换为 FashionCLIP embedding，
// 评分出口和天气硬约束不需要改变。
const NEUTRAL_COLORS = ['黑', '白', '灰', '米', '棕', '咖', '卡其', '藏青', 'navy', 'cream', 'beige', 'brown', 'grey', 'gray'];
const COLOR_FAMILIES = [
  ['红', '橙', '黄', '酒红', '棕', '驼', 'coral', 'burgundy', 'brown', 'yellow'],
  ['蓝', '绿', '紫', 'navy', 'blue', 'green', 'purple'],
  ['黑', '白', '灰', '米', '卡其', 'cream', 'beige', 'grey', 'gray', 'black', 'white']
];

function tagList(item, field) {
  const values = item.ai_tags?.[field] ?? item[field] ?? [];
  return (Array.isArray(values) ? values : [values]).filter(Boolean).map(value => String(value).trim().toLowerCase());
}

function overlap(left, right) {
  const a = new Set(left); const b = new Set(right);
  if (!a.size || !b.size) return 0;
  let shared = 0; for (const value of a) if (b.has(value)) shared += 1;
  return shared / Math.max(a.size, b.size);
}

function isNeutral(color) { return NEUTRAL_COLORS.some(token => color.includes(token)); }
function colorFamily(color) { return COLOR_FAMILIES.findIndex(family => family.some(token => color.includes(token))); }
function colorHarmony(left, right) {
  const colorsA = tagList(left, 'colors'); const colorsB = tagList(right, 'colors');
  if (!colorsA.length || !colorsB.length) return 1;
  let best = 0;
  for (const colorA of colorsA) for (const colorB of colorsB) {
    if (colorA === colorB) best = Math.max(best, 4);
    else if (isNeutral(colorA) || isNeutral(colorB)) best = Math.max(best, 3);
    else if (colorFamily(colorA) >= 0 && colorFamily(colorA) === colorFamily(colorB)) best = Math.max(best, 2);
    else best = Math.max(best, 1);
  }
  return best;
}

export function outfitCompatibility(pieces) {
  let style = 0; let colors = 0; let material = 0; let visual = 0; let visualPairs = 0; let pairs = 0;
  for (let index = 0; index < pieces.length; index += 1) for (let next = index + 1; next < pieces.length; next += 1) {
    const left = pieces[index]; const right = pieces[next]; pairs += 1;
    style += overlap(tagList(left, 'styles'), tagList(right, 'styles')) * 10;
    colors += colorHarmony(left, right);
    const leftMaterial = String(left.ai_tags?.material || left.material || '').toLowerCase();
    const rightMaterial = String(right.ai_tags?.material || right.material || '').toLowerCase();
    if (leftMaterial && rightMaterial && leftMaterial === rightMaterial) material += 1;
    const vectorA = left.visual_embedding; const vectorB = right.visual_embedding;
    if (Array.isArray(vectorA) && Array.isArray(vectorB) && vectorA.length === vectorB.length && vectorA.length > 0) {
      let dot = 0; let normA = 0; let normB = 0;
      for (let vectorIndex = 0; vectorIndex < vectorA.length; vectorIndex += 1) { dot += vectorA[vectorIndex] * vectorB[vectorIndex]; normA += vectorA[vectorIndex] ** 2; normB += vectorB[vectorIndex] ** 2; }
      if (normA && normB) { visual += Math.max(-1, Math.min(1, dot / Math.sqrt(normA * normB))) * 10; visualPairs += 1; }
    }
  }
  if (!pairs) return { total: 0, style: 0, colors: 0, material: 0 };
  const tagTotal = (style + colors + material) / pairs;
  const visualScore = visualPairs ? visual / visualPairs : null;
  const semanticRaw = visualScore == null ? tagTotal : tagTotal * 0.65 + visualScore * 0.35;
  return {
    // 对用户展示为 0–100 分：40 是“已通过合身/天气/场合硬约束”的基础分，
    // 标签与视觉语义协调度继续拉开差距。避免把原始 3–4 的特征均值误读为低分。
    total: Math.max(0, Math.min(100, Math.round(40 + semanticRaw * 4))),
    style: Math.round(style / pairs * 10) / 10,
    colors: Math.round(colors / pairs * 10) / 10,
    material: Math.round(material / pairs * 10) / 10,
    visual: visualScore == null ? null : Math.round(visualScore * 10) / 10
  };
}

function thermalTarget(degrees) {
  if (degrees <= 5) return 5;
  if (degrees <= 12) return 4;
  if (degrees <= 18) return 3;
  if (degrees <= 25) return 2;
  return 1;
}

function weatherAttributes(item) {
  return { ...(item?.ai_tags?.weather || {}), ...(item?.weather || {}) };
}

function itemWarmth(item) {
  return Number(item?.ai_tags?.warmth ?? item?.warmth ?? 2);
}

function garmentText(item) {
  return `${item?.name || ''} ${item?.ai_tags?.material || item?.material || ''} ${item?.ai_tags?.silhouette || ''} ${(item?.ai_tags?.styles || item?.styles || []).join(' ')}`.toLowerCase();
}

function weatherFitScore(item, degrees, weather = {}) {
  weather = weather || {};
  const attributes = weatherAttributes(item);
  let value = 0;
  const targetWarmth = thermalTarget(degrees);
  if (Number.isFinite(attributes.min_temp) || Number.isFinite(attributes.max_temp)) {
    if (Number.isFinite(attributes.min_temp) && degrees < attributes.min_temp) value -= 6;
    else if (Number.isFinite(attributes.max_temp) && degrees > attributes.max_temp) value -= 6;
    else value += 5;
  } else {
    const warmth = itemWarmth(item);
    value += Math.max(-4, 4 - Math.abs(warmth - targetWarmth) * 2);
  }
  if (weather.isRainy) {
    if (attributes.rain_ready === true) value += 6;
    if (attributes.rain_ready === false) value -= item.category === 'shoes' ? 6 : 2;
    if (attributes.rain_ready == null && item.category === 'shoes') value -= 2;
  }
  if (Number(weather.windSpeed) >= 25) {
    if (attributes.windproof) value += 4;
    else if (item.category === 'outerwear') value += 1;
  }
  if (Number(weather.uvIndex) >= 6 && attributes.sun_protection) value += 3;
  if (degrees >= 27 && attributes.breathable) value += 3;
  return value;
}

function score(item, scene, degrees, weather = {}) {
  let value = 0;
  if (sceneMatch(item, scene)) value += 6;
  value += weatherFitScore(item, degrees, weather);
  value += Math.max(0, 3 - (item.wear_count || 0));
  return value;
}

function weatherNote(weather) {
  if (!weather?.city) return '';
  const details = [`${weather.city}体感 ${weather.apparentTemperature ?? weather.temperature ?? '—'}°C`];
  if (Number.isFinite(weather.rainProbability) && weather.rainProbability >= 30) details.push(`降水概率 ${weather.rainProbability}%`);
  if (Number.isFinite(weather.windSpeed) && weather.windSpeed >= 25) details.push(`风速 ${weather.windSpeed} km/h`);
  return `${details.join('，')}。`;
}

function weatherAdvice(weather) {
  if (!weather) return '';
  const advice = [];
  if (weather.isRainy) advice.push('有雨或降水概率较高，建议带伞并避开不耐水鞋履。');
  if (Number.isFinite(weather.uvIndex) && weather.uvIndex >= 6) advice.push('紫外线较强，可加帽子或防晒外套。');
  if (Number.isFinite(weather.windSpeed) && weather.windSpeed >= 25) advice.push('风较大，优先选择有外层的方案。');
  return advice.join('');
}

function temperatureAdvice(degrees) {
  if (degrees <= 5) return '严寒体感，优先高保暖外层、长裤和保暖鞋履。';
  if (degrees <= 12) return '偏冷体感，优先针织/长袖与保暖外套。';
  if (degrees <= 18) return '早晚偏凉，优先可穿脱的叠搭。';
  if (degrees <= 25) return '体感舒适，选择轻中等保暖层。';
  return '体感偏热，优先透气、轻薄的单品。';
}

function outfitName(pieces, sceneName, degrees, weather, index) {
  const text = pieces.map(garmentText).join(' ');
  const colors = pieces.flatMap(item => tagList(item, 'colors')).join(' ');
  const scene = SCENE_IDS[sceneName] || 'casual';
  const slot = ['casual','office','date','weekend','formal'].indexOf(scene);
  // 同一色系随场合切换意象，保留原有主题与排序。
  const palettes = [
    [/红|酒红|burgundy|red/, ['海棠','丹枫','蔷薇','绯霞','胭脂']],
    [/蓝|blue|navy/, ['天青','远山','晴海','碧湾','星澜']],
    [/驼|棕|咖|brown|camel/, ['栗香','琥珀','蜜糖','秋林','鎏金']],
    [/绿|green/, ['青柠','青竹','青禾','松野','翡翠']],
    [/白|米|white|cream|beige/, ['白梨','素雪','茉莉','白帆','珍珠']],
    [/黑|black/, ['墨兰','玄墨','夜樱','暮山','曜石']],
    [/灰|gray|grey/, ['烟雨','云岩','银杏','烟岚','银辉']]
  ];
  const palette = palettes.find(([pattern]) => pattern.test(colors))?.[1];
  let mood = palette?.[slot];
  if (!mood && /牛仔|denim/.test(text)) mood = '晴川';
  if (!mood && /针织|毛衣|knit/.test(text)) mood = '暖绒';
  if (!mood) mood = weather?.isRainy ? '听雨' : degrees <= 10 ? '冬晴' : '清欢';
  const themes = {
    casual: ['花开有信','风过窗台','小巷闻香','午后诗笺','沿街拾光','半日清闲','庭院茶叙','微风入怀','窗边小憩','晚风轻吟','花店偶遇','归途有灯'],
    office: ['早班序曲','城市剪影','周一主场','独立宣言','晨间提案','从容步调','街角咖啡','准点心情','利落登场','都会笔记','午休漫步','下班以后'],
    date: ['心动预告','月光来信','花间私语','赴约时分','浪漫旁白','落日情书','微醺玫瑰','温柔暗号','星光约定','怦然一刻','晚风告白','甜蜜番外'],
    weekend: ['逃离计划','山野来信','沿途有风','漫游地图','海边假日','远方序章','自由航线','城市出走','风景收集','落日旅人','周末留白','下一站晴'],
    formal: ['夜色序曲','星河赴宴','丝绒月光','香槟时刻','鎏光入场','晚星独白','午夜华尔兹','流光剪影','夜幕主角','烛光邀约','璀璨余韵','月下盛装']
  };
  return mood + ' · ' + themes[scene][index % themes[scene].length];
}

function hasStyle(item, terms) {
  const text = `${tagList(item, 'styles').join(' ')} ${item.name || ''}`.toLowerCase();
  return terms.some(term => text.includes(term));
}

function isSportBottom(item) {
  return item?.category === 'bottom' && hasStyle(item, ['运动', '机能', 'sport', 'functional', '裙裤']);
}

function isSportTop(item) {
  if (item?.category !== 'top') return false;
  return hasStyle(item, ['t恤', '短袖', '短t', 'tee', '运动', 'sport', '休闲']);
}

function styleRelationship(pieces) {
  const bottoms = pieces.filter(item => item.category === 'bottom');
  const shoes = pieces.filter(item => item.category === 'shoes');
  const hasSportBottom = bottoms.some(isSportBottom);
  const hasHeels = shoes.some(item => hasStyle(item, ['高跟', '细跟', 'heel', '尖头'])) ;
  const hasBeachShoes = shoes.some(item => hasStyle(item, ['沙滩', '凉鞋', '海岛', 'sandal']));
  const hasFormalBottom = bottoms.some(item => hasStyle(item, ['西裤', '缎面', '鱼尾', '通勤', '优雅', 'classic']));
  const hasSportShoes = shoes.some(item => hasStyle(item, ['运动鞋', '跑鞋', 'sneaker']));
  // 同风格单品需要呼应；不同类别的“上衣/外套/下装/鞋履”则应该完成互补。
  if (hasSportBottom && hasHeels) return { value: -12, note: '运动下装与高跟鞋风格冲突' };
  if (hasBeachShoes && pieces.some(item => hasStyle(item, ['羊毛', '羽绒', '冬季']))) return { value: -10, note: '沙滩鞋与冬季保暖单品冲突' };
  if (hasSportBottom && hasSportShoes) return { value: 5, note: '运动风下装与鞋履呼应' };
  if (hasFormalBottom && hasHeels) return { value: 5, note: '正式下装与高跟鞋呼应' };
  return { value: 0, note: '类别互补，风格无明显冲突' };
}

function outfitScore(pieces, scene, degrees, weather, compatibility) {
  const averageWeather = pieces.reduce((sum, item) => sum + weatherFitScore(item, degrees, weather), 0) / pieces.length;
  const temperaturePrecision = pieces.reduce((sum, item) => {
    const attributes = item.ai_tags?.weather || item.weather || {};
    const min = Number(attributes.min_temp); const max = Number(attributes.max_temp);
    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return sum + 0.55;
    const center = (min + max) / 2; const halfRange = (max - min) / 2;
    return sum + Math.max(0, 1 - Math.abs(degrees - center) / Math.max(halfRange, 1));
  }, 0) / pieces.length;
  const weatherScore = Math.max(0, Math.min(25, Math.round(8 + temperaturePrecision * 12 + Math.max(0, averageWeather) * 1.1)));
  const sceneRate = pieces.filter(item => sceneMatch(item, scene)).length / pieces.length;
  const sceneScore = Math.round(sceneRate * 20);
  const colorScore = Math.min(20, Math.round((compatibility.colors / 4) * 20));
  // 不同类别的衣服本来就不应“很像”；风格项以共同标签和视觉语义作温和加分。
  const relationship = styleRelationship(pieces);
  const styleScore = Math.max(0, Math.min(20, Math.round(8 + compatibility.style * 1.2 + Math.max(0, compatibility.visual || 0) * 0.5 + relationship.value)));
  const hasShoes = pieces.some(item => item.category === 'shoes');
  const hasBody = pieces.some(item => item.category === 'dress') || (pieces.some(item => item.category === 'top') && pieces.some(item => item.category === 'bottom'));
  const hasLayer = !((degrees < 18 || Number(weather?.windSpeed) >= 25)) || pieces.some(item => item.category === 'outerwear');
  const silhouetteScore = hasShoes && hasBody && hasLayer ? 10 : 4;
  const fitScore = 5;
  return { total: Math.min(100, weatherScore + sceneScore + colorScore + styleScore + silhouetteScore + fitScore), weather: weatherScore, scene: sceneScore, colors: colorScore, style: styleScore, layering: silhouetteScore, fit: fitScore, relationship: relationship.note };
}

export function recommendOutfits({ items, snapshot, sceneName, degrees, weather, lockedId }) {
  const scene = SCENE_IDS[sceneName] || 'casual';
  const apparent = Number(weather?.apparentTemperature);
  const effectiveDegrees = weather?.apparentTemperature != null && weather.apparentTemperature !== '' && Number.isFinite(apparent) ? apparent : degrees;
  const normalizedWeather = weather ? { ...weather, isRainy: Boolean(weather.isRainy || Number(weather.rainProbability) >= 50 || Number(weather.precipitation) > 0.1) } : null;
  const seasonallyAppropriate = item => {
    const warmth = itemWarmth(item);
    const attributes = weatherAttributes(item);
    const minTemperature = Number(attributes.min_temp);
    const maxTemperature = Number(attributes.max_temp);
    // 吊带、缎面等低保暖连衣裙即便能被大衣覆盖，冬季日常也不进入候选。
    if (item.category === 'dress' && warmth <= 2 && effectiveDegrees < 15) return false;
    if (item.category === 'dress' && Number.isFinite(minTemperature) && effectiveDegrees < minTemperature) return false;
    // 标注了适穿最高温的单品不应在明显更热的天气入选，防止夏天出现毛衣/厚外套。
    if (Number.isFinite(maxTemperature) && effectiveDegrees > maxTemperature + 1) return false;
    const lowerText = garmentText(item);
    if (item.category === 'shoes' && effectiveDegrees < 15) {
      if (/露跟|漏跟|露脚跟|后空|露趾|鱼嘴|凉鞋|凉拖|拖鞋|穆勒|slingback|mule|sandal|open[ -]?(heel|toe)|backless/.test(lowerText)) return false;
      if (Number.isFinite(minTemperature) && attributes.min_temp != null && effectiveDegrees < minTemperature) return false;
    }
    const isWarmMaterial = ['毛衣', '针织', '羊毛', '羊绒', '抓绒', '加绒', '羽绒', '高领', '卫衣'].some(token => lowerText.includes(token));
    const isLongSleeve = ['长袖', '衬衫', '针织', '毛衣', '开衫'].some(token => lowerText.includes(token));
    // 缺少温度标签时仍以材质、类别和保暖度兜底，避免高温推荐厚实单品。
    if (effectiveDegrees >= 26 && (isWarmMaterial || warmth >= 3)) return false;
    if (effectiveDegrees >= 30 && item.category === 'top' && isLongSleeve && !attributes.breathable) return false;
    if (effectiveDegrees >= 23 && item.category === 'outerwear' && !(attributes.sun_protection || (attributes.breathable && warmth <= 2))) return false;
    // 冬季推荐中，短袖不能仅因可叠穿外套而成为主上衣；保暖层必须来自长袖或高保暖上衣。
    const isShortSleeveTop = item.category === 'top' && ['短袖', '短t', 't恤', 'tee', 'short sleeve', 'short-sleeve'].some(token => lowerText.includes(token));
    if (isShortSleeveTop && warmth <= 2 && effectiveDegrees < 15) return false;
    // 短裤与运动裙裤仅服务于偏热的夏季；普通 A 字半裙不受此规则影响。
    const isSummerShortBottom = item.category === 'bottom' && ['短裤', 'shorts', '运动裙裤', 'skort'].some(token => lowerText.includes(token));
    if (isSummerShortBottom && effectiveDegrees < 24) return false;
    return true;
  };
  const usable = items.filter(item => item.availability === 'available' && evaluateFit(item, snapshot).level !== 'tight' && seasonallyAppropriate(item));
  const byScore = category => usable.filter(item => item.category === category).sort((left, right) => score(right, scene, effectiveDegrees, normalizedWeather) - score(left, scene, effectiveDegrees, normalizedWeather));
  const tops = byScore('top');
  const bottoms = byScore('bottom');
  const shoes = byScore('shoes');
  const outerwear = byScore('outerwear');
  const dresses = byScore('dress');
  const alerts = [];
  if (normalizedWeather?.isRainy && !shoes.some(item => item.weather?.rain_ready === true)) alerts.push('衣柜中暂无已标记防水的鞋履，雨天请优先选耐水鞋或准备备用鞋。');
  if (effectiveDegrees <= 12 && !outerwear.some(item => Number(item.warmth || 0) >= 3)) alerts.push('体感偏冷，但衣柜中没有足够保暖的可穿外层。');
  if (Number(normalizedWeather?.uvIndex) >= 6 && !usable.some(item => item.weather?.sun_protection)) alerts.push('紫外线较强，衣柜中暂无标记为防晒的单品。');
  const outfits = [];
  const locked = lockedId == null ? null : usable.find(item => item.id === lockedId);
  const ranked = category => locked?.category === category ? [locked] : byScore(category).slice(0, 6);
  const candidateTops = ranked('top'); const candidateBottoms = ranked('bottom'); const candidateShoes = ranked('shoes'); const candidateOuterwear = ranked('outerwear'); const candidateDresses = ranked('dress');
  const needsOuterwear = locked?.category === "outerwear" || effectiveDegrees < 18 || Number(normalizedWeather?.windSpeed) >= 25;
  const addCandidate = (pieces, type) => {
    if (lockedId != null) {
      if (!locked) return;
      if (locked.category === 'bag') pieces.push(locked);
      if (!pieces.includes(locked)) return;
    }
    if (!pieces.length || !pieces.some(item => item.category === 'shoes')) return;
    const layers = pieces.filter(item => ['top', 'outerwear'].includes(item.category));
    const knit = item => /针织|毛衣|开衫|knit|cardigan|sweater/.test(garmentText(item));
    if (layers.filter(knit).length > 1) return;
    if (new Set(pieces.map(item => item.id)).size !== pieces.length) return;
    const sportBottom = pieces.find(isSportBottom);
    // 运动下装只和 T 恤/运动休闲上装组合，避免与针织衫或衬衫混搭。
    if (sportBottom && !pieces.some(isSportTop)) return;
    const compatibility = outfitCompatibility(pieces);
    const breakdown = outfitScore(pieces, scene, effectiveDegrees, normalizedWeather, compatibility);
    outfits.push({ rawPieces: pieces, type, compatibility, breakdown, candidateScore: breakdown.total });
  };
  for (const top of candidateTops) for (const bottom of candidateBottoms) for (const shoe of candidateShoes) {
    if (needsOuterwear && candidateOuterwear.length) {
      for (const coat of candidateOuterwear) addCandidate([top, coat, bottom, shoe], 'separates');
    } else addCandidate([top, bottom, shoe], 'separates');
  }
  for (const dress of candidateDresses) for (const shoe of candidateShoes) {
    if (needsOuterwear && candidateOuterwear.length) for (const coat of candidateOuterwear) addCandidate([dress, coat, shoe], 'dress');
    else addCandidate([dress, shoe], 'dress');
  }
  const ordered = outfits.sort((left, right) => right.candidateScore - left.candidateScore);
  const diverse = [];
  for (const candidate of ordered) {
    const candidateIds = new Set(candidate.rawPieces.map(item => item.id));
    const tooSimilar = locked ? diverse.some(chosen => chosen.rawPieces.filter(item => item !== locked && candidateIds.has(item.id)).length >= Math.max(1, candidate.rawPieces.length - 2)) : diverse.some(chosen => chosen.rawPieces.filter(item => candidateIds.has(item.id)).length >= Math.min(3, candidate.rawPieces.length - 1));
    if (!tooSimilar) diverse.push(candidate);
    if (diverse.length === 12) break;
  }
  for (const candidate of ordered) { if (diverse.length >= 12) break; if (!diverse.includes(candidate)) diverse.push(candidate); }
  const selected = diverse.map((outfit, index) => ({
    id: `${outfit.type}-${index + 1}`,
    title: outfitName(outfit.rawPieces, sceneName, effectiveDegrees, normalizedWeather, index),
    pieces: outfit.rawPieces.map(item => ({ id: item.id, name: item.name, category: CATEGORY_LABELS[item.category] || item.category })),
    compatibility: { ...outfit.compatibility, total: outfit.breakdown.total }, breakdown: outfit.breakdown,
    reason: `${weatherNote(normalizedWeather)}${sceneName}优先；已排除不合身和非可穿状态的衣物。穿搭打分 ${outfit.breakdown.total}/100（天气 ${outfit.breakdown.weather}/25、场合 ${outfit.breakdown.scene}/20、配色 ${outfit.breakdown.colors}/20、风格 ${outfit.breakdown.style}/20、层次 ${outfit.breakdown.layering}/10、合身 ${outfit.breakdown.fit}/5）。风格关系：${outfit.breakdown.relationship}。${temperatureAdvice(effectiveDegrees)}${weatherAdvice(normalizedWeather)}`
  }));
  const hasVisualVectors = usable.filter(item => Array.isArray(item.visual_embedding) && item.visual_embedding.length > 0).length >= 3;
  const model = hasVisualVectors ? (normalizedWeather ? '视觉向量 + 标签相似度 + 天气硬约束 v4' : '视觉向量 + 标签相似度 v4') : (normalizedWeather ? '标签相似度 + 天气硬约束 v3' : '标签相似度推荐 v3');
  return { model, outfits: selected, excludedTight: items.filter(item => evaluateFit(item, snapshot).level === 'tight').map(item => item.id), weather: normalizedWeather, alerts };
}
