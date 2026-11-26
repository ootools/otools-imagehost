import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMultipart } from './multipart.ts';

test('multipart body is byte-exact and keeps binary payload intact', () => {
  const bytes = new Uint8Array([0x00, 0x01, 0x02, 0x0d, 0x0a, 0xff, 0x80]);
  const payload = buildMultipart(
    [{ name: 'reqtype', value: 'fileupload' }],
    [{ name: 'fileToUpload', filename: 'a"b.png', contentType: 'image/png', bytes }],
    'TESTBOUNDARY',
  );
  const enc = new TextEncoder();
  const head = enc.encode(
    '--TESTBOUNDARY\r\n' +
      'Content-Disposition: form-data; name="reqtype"\r\n\r\nfileupload\r\n' +
      '--TESTBOUNDARY\r\n' +
      'Content-Disposition: form-data; name="fileToUpload"; filename="a_b.png"\r\n' +
      'Content-Type: image/png\r\n\r\n',
  );
  const tail = enc.encode('\r\n--TESTBOUNDARY--\r\n');
  const expected = new Uint8Array(head.length + bytes.length + tail.length);
  expected.set(head, 0);
  expected.set(bytes, head.length);
  expected.set(tail, head.length + bytes.length);
  assert.deepEqual(Array.from(payload.body), Array.from(expected));
  assert.equal(payload.contentType, 'multipart/form-data; boundary=TESTBOUNDARY');
});

test('multipart includes all fields before files', () => {
  const payload = buildMultipart(
    [{ name: 'token', value: 'abc' }, { name: 'key', value: 'k.png' }],
    [{ name: 'file', filename: 'k.png', contentType: 'image/png', bytes: new Uint8Array([1]) }],
    'B',
  );
  const text = new TextDecoder().decode(payload.body);
  assert.ok(text.indexOf('name="token"') < text.indexOf('name="key"'));
  assert.ok(text.indexOf('name="key"') < text.indexOf('filename="k.png"'));
});
