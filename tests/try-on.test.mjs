import test from 'node:test';
import assert from 'node:assert/strict';
import {validateLook} from '../try-on.mjs';

const look=['demo-top-white','demo-bottom-satin-champagne','demo-shoes-white'];
test('demo try-on resolves canonical items regardless of order',()=>{
  assert.deepEqual(validateLook(look).map(i=>i.id),[...look].sort());
  assert.deepEqual(validateLook(look),validateLook([...look].reverse()));
});
test('reject unknown, duplicate and incomplete trial outfits',()=>{
  for(const ids of [null,[],look.slice(1),[...look,look[0]],[...look,'external'],[...look,'https://example.org/a.png']]){
    assert.equal(validateLook(ids),null);
  }
});
