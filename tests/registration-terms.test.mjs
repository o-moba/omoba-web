import test from 'node:test';
import assert from 'node:assert/strict';
import { registrationEdition, termsCookie } from '../src/lib/registration-terms.mjs';

test('registration requires published regional documents and a host-scoped cookie', () => {
  assert.deepEqual(registrationEdition({ OMOBA_MARKET: 'ru' }), { version: '1', key: 'ru.1' });
  assert.equal(termsCookie(true), '__Host-omoba-terms');
  assert.equal(registrationEdition({ OMOBA_MARKET: 'cn' }), null);
  for (const version of ['', '0-draft', '../ru/1', 'missing']) {
    assert.equal(registrationEdition({ OMOBA_MARKET: 'global', OMOBA_GLOBAL_LEGAL_VERSION: version }), null);
  }
});
