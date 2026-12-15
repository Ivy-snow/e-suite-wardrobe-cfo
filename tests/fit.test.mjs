import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFit } from '../packages/domain/fit.js';
import { parseWardrobeImport } from '../packages/domain/import.js';

test('上装在胸围 +8、肩宽 +1 时为合身', () => {
  const result = evaluateFit({ category: 'top', measurements: { chest: 104, shoulder: 45 } }, { chest: 96, shoulder: 44 });
  assert.equal(result.level, 'fit'); assert.deepEqual(result.details.map(x => x.ease), [8, 1]);
});
test('下装取最严重部位，不取平均值', () => {
  const result = evaluateFit({ category: 'bottom', measurements: { waist: 78, hip: 100 } }, { waist: 77, hip: 96 });
  assert.equal(result.level, 'snug');
});
test('缺少参与部位时不猜测，返回无法判断', () => {
  const result = evaluateFit({ category: 'top', measurements: { chest: 104 } }, { chest: 96, shoulder: 44 });
  assert.equal(result.level, 'unknown'); assert.match(result.reason, /成衣shoulder/);
});
test('鞋履明确不参与围度判定', () => {
  const result = evaluateFit({ category: 'shoes', measurements: {} }, { chest: 96 });
  assert.equal(result.level, 'unknown'); assert.match(result.reason, /不参与/);
});

test('v1 导入会生成 v2 尺寸结构和体型快照', () => {
  const result = parseWardrobeImport(JSON.stringify({ schema_version: 1, items: [{ id: 'top-1', name: '衬衫', category: 'top' }], profile: { fields: { chest: { value: '90' }, shoulder: { value: '40' } } } }));
  assert.equal(result.data.schema_version, 2);
  assert.equal(result.data.items[0].measurements.chest, null);
  assert.equal(result.data.body_snapshots[0].chest, 90);
  assert.equal(result.report.migrated, true);
});
