/* =====================================================================
   CHECKS FOR RETURNING TO THE SCREEN YOU LEFT
   Run with:  node --test src/lib/screenSpot.test.ts
   ===================================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spotIn, stepsTo, type NavState } from './screenSpot.ts';

// A made-up app: tabs holding the shelf (a stack of screens) and Settings.
// "tab" is the tab showing, "shelf" the screens piled up in the shelf.
function app(tab: number, shelf: string[]): NavState {
  return {
    key: 'tabs', type: 'tab', index: tab,
    routes: [
      { key: 'binders', name: 'binders', state: { key: 'stack', type: 'stack', index: shelf.length - 1, routes: shelf.map((key) => ({ key, name: key })) } },
      { key: 'settings', name: 'settings' },
    ],
  };
}

test('the spot is the screen showing in each navigator, outermost first', () => {
  assert.deepEqual(spotIn(app(0, ['shelf', 'binder'])), [{ navigator: 'tabs', route: 'binders' }, { navigator: 'stack', route: 'binder' }]);
  assert.deepEqual(spotIn(undefined), []);
});

test('going back to a screen underneath closes what is on top of it', () => {
  const spot = spotIn(app(0, ['shelf']));
  assert.deepEqual(stepsTo(spot, app(0, ['shelf', 'binder', 'lists'])), [{ type: 'POP', payload: { count: 2 }, target: 'stack' }]);
});

test('going back to another tab switches to it and uncovers the screen there', () => {
  const spot = spotIn(app(0, ['shelf', 'list']));
  assert.deepEqual(stepsTo(spot, app(1, ['shelf', 'list', 'decks'])), [
    { type: 'JUMP_TO', payload: { name: 'binders' }, target: 'tabs' },
    { type: 'POP', payload: { count: 1 }, target: 'stack' },
  ]);
});

test('the screen already showing needs nothing done', () => {
  assert.deepEqual(stepsTo(spotIn(app(1, ['shelf'])), app(1, ['shelf'])), []);
});

test('a screen that was closed cannot be returned to', () => {
  assert.equal(stepsTo(spotIn(app(0, ['shelf', 'binder'])), app(0, ['shelf'])), null);
  assert.equal(stepsTo([], app(0, ['shelf'])), null);
});
