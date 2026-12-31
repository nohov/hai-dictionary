import test from 'node:test';
import assert from 'node:assert/strict';
import { isShortcutHelpKey, SHORTCUT_GROUPS } from '../src/shortcuts.js';

const event = (overrides = {}) => ({
  key: '?',
  code: 'Slash',
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  defaultPrevented: false,
  isComposing: false,
  ...overrides,
});

test('opens the shortcut guide with the question-mark key', () => {
  assert.equal(isShortcutHelpKey(event()), true);
});

test('opens the shortcut guide with Command-or-Control plus slash', () => {
  assert.equal(isShortcutHelpKey(event({ key: '/', metaKey: true })), true);
  assert.equal(isShortcutHelpKey(event({ key: '/', ctrlKey: true })), true);
  assert.equal(isShortcutHelpKey(event({ key: '7', code: 'Slash', ctrlKey: true })), true);
});

test('ignores unrelated, modified, consumed, and composing keystrokes', () => {
  assert.equal(isShortcutHelpKey(event({ key: 'a' })), false);
  assert.equal(isShortcutHelpKey(event({ key: '?', altKey: true })), false);
  assert.equal(isShortcutHelpKey(event({ key: '/', ctrlKey: true, altKey: true })), false);
  assert.equal(isShortcutHelpKey(event({ key: '?', defaultPrevented: true })), false);
  assert.equal(isShortcutHelpKey(event({ key: '?', isComposing: true })), false);
});

test('the cheat sheet labels the existing navigation and word shortcuts accurately', () => {
  const titles = SHORTCUT_GROUPS.map(({ title }) => title);
  assert.equal(new Set(titles).size, titles.length);
  const groups = Object.fromEntries(SHORTCUT_GROUPS.map(({ title, items }) => [title, items]));
  assert.ok(groups.Navigation.some((item) => item.label === 'History' && item.mac === '⌘4'));
  assert.ok(
    groups['Word actions'].some((item) => item.label === 'Save card' && item.other === 'Ctrl+D'),
  );
  assert.ok(
    groups['View and settings'].some(
      (item) => item.label === 'Reset zoom' && item.other === 'Ctrl+0',
    ),
  );
  assert.ok(
    groups.Reader.some(
      (item) => item.label === 'Extend selection' && item.other === 'Shift+Left / Shift+Right',
    ),
  );
});
