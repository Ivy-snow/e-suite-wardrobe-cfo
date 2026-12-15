/** 可复核的合身规则，不依赖浏览器、数据库或 AI。 */
export const FIT_RULE_VERSION = 'default-v1';

const RULES = {
  chest: { loose: 18, fit: 8, snug: 4 }, shoulder: { loose: 6, fit: 1, snug: -1 },
  waist: { loose: 10, fit: 4, snug: 1 }, hip: { loose: 16, fit: 8, snug: 4 }
};
const REQUIRED = { top: ['chest', 'shoulder'], outerwear: ['chest', 'shoulder'], bottom: ['waist', 'hip'], dress: ['chest', 'waist', 'hip'] };
const SEVERITY = { unknown: 5, tight: 4, snug: 3, fit: 2, loose: 1 };

function number(value) { if (value === '' || value === null || value === undefined) return null; const parsed = Number(value); return Number.isFinite(parsed) ? parsed : null; }
export function fitLabel(level) { return ({ loose: '偏大', fit: '合身', snug: '偏紧', tight: '不合身', unknown: '无法判断' })[level] || '无法判断'; }
export function partLabel(part) { return ({ chest: '胸围', shoulder: '肩宽', waist: '腰围', hip: '臀围' })[part] || part; }
export function levelForEase(part, ease) { const rule = RULES[part]; if (!rule || !Number.isFinite(ease)) return 'unknown'; if (ease >= rule.loose) return 'loose'; if (ease >= rule.fit) return 'fit'; if (ease >= rule.snug) return 'snug'; return 'tight'; }

/** @param {{category: string, measurements?: object}} garment @param {object|null} snapshot */
export function evaluateFit(garment, snapshot) {
  const parts = REQUIRED[garment?.category];
  if (!parts) return { level: 'unknown', details: [], missing: [], reason: '该品类不参与围度判定', ruleVersion: FIT_RULE_VERSION };
  if (!snapshot) return { level: 'unknown', details: [], missing: ['体型快照'], reason: '尚未录入体型快照', ruleVersion: FIT_RULE_VERSION };
  const missing = [], details = [], measurements = garment.measurements || {};
  for (const part of parts) {
    const garmentValue = number(measurements[part]), bodyValue = number(snapshot[part]);
    if (garmentValue === null) missing.push(`成衣${part}`);
    if (bodyValue === null) missing.push(`人体${part}`);
    if (garmentValue === null || bodyValue === null) continue;
    const ease = Number((garmentValue - bodyValue).toFixed(1));
    details.push({ part, garment: garmentValue, body: bodyValue, ease, level: levelForEase(part, ease) });
  }
  if (missing.length) return { level: 'unknown', details, missing, reason: `缺少${missing.join('、')}`, ruleVersion: FIT_RULE_VERSION };
  const level = details.reduce((current, detail) => SEVERITY[detail.level] > SEVERITY[current] ? detail.level : current, 'loose');
  const signed = value => value > 0 ? `+${value}` : String(value);
  return { level, details, missing: [], reason: details.map(d => `${partLabel(d.part)}放松量 ${signed(d.ease)} cm`).join('；'), ruleVersion: FIT_RULE_VERSION };
}
