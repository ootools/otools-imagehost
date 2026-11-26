import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLinks } from './linker.ts';

test('buildLinks produces all four formats', () => {
  const links = buildLinks('https://files.catbox.moe/abc.png', 'my image.png');
  assert.equal(links.url, 'https://files.catbox.moe/abc.png');
  assert.equal(links.markdown, '![my image\\.png](https://files.catbox.moe/abc.png)');
  assert.equal(links.html, '<img src="https://files.catbox.moe/abc.png" alt="my image.png" />');
  assert.equal(links.bbcode, '[img]https://files.catbox.moe/abc.png[/img]');
});

test('URL with parentheses is wrapped in angle brackets for Markdown', () => {
  const links = buildLinks('https://x.test/a(b).png', 'shot');
  assert.equal(links.markdown, '![shot](<https://x.test/a(b).png>)');
});

test('HTML attributes are escaped', () => {
  const links = buildLinks('https://x.test/a"b.png', '<tag>');
  assert.ok(!links.html.includes('<tag>'));
  assert.ok(links.html.includes('&lt;tag&gt;'));
  assert.ok(links.html.includes('&quot;'));
});
