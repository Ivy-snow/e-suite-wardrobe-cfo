import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveAvatarProfile } from '../packages/domain/avatar-profile.js';

test('体型快照生成可解释的默认试穿模特预设', () => {
  const avatar = deriveAvatarProfile({ height: 155, chest: 88, waist: 66, hip: 98 }, { fields: { fit: { value: '合身' } } });
  assert.equal(avatar.heightBand.id, 'petite');
  assert.equal(avatar.silhouette.id, 'lower-balanced');
  assert.match(avatar.prompt, /自然、真实/);
});
test('没有围度时保持中性默认模特，不臆测体型', () => {
  const avatar = deriveAvatarProfile();
  assert.equal(avatar.hasMeasurements, false);
  assert.equal(avatar.silhouette.id, 'balanced');
});
