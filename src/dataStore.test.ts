import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createImagehostStore, type DataApi, type DataRecord } from './dataStore.ts';
import { CONFIG_KEY, defaultConfig, type StorageLike } from './config.ts';
import { HISTORY_KEY } from './history.ts';
import type { HistoryEntry } from './types.ts';

const configType = 'imagehost.config.v1', imageType = 'imagehost.image.v1', localType = 'imagehost.local.v1';
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function fixture() {
  const records = new Map<string, DataRecord<any, any>>(); let failure = ''; let resync = false;
  const error = (code: string) => Object.assign(new Error(code), { code });
  const api: DataApi = {
    async get({ type, id }) { return copy(records.get(`${type}/${id}`) ?? null); },
    async put(request) {
      if (request.id === failure) { failure = ''; throw error('storageFailed'); }
      const key = `${request.type}/${request.id}`, old = records.get(key);
      if ((old?.revision ?? 0) !== request.expectedRevision) throw error('conflict');
      if (old?.deleted) throw error('deleted');
      const row = { type: request.type, id: request.id, revision: request.expectedRevision + 1, deleted: false, data: copy(request.data), privateData: copy(request.privateData ?? null) };
      records.set(key, row);return copy(row);
    },
    async list({ type, cursor }) {
      if (cursor && resync) { resync = false; throw error('resyncRequired'); }
      const all = [...records.values()].filter(row => row.type === type).sort((a, b) => a.id.localeCompare(b.id));
      const offset = Number(cursor ?? 0), end = offset + 2;
      return { items: copy(all.slice(offset, end)), next: end < all.length ? String(end) : null, after: 'snapshot' };
    },
    async remove({ type, id, expectedRevision }) {
      const row = records.get(`${type}/${id}`);if (!row || row.revision !== expectedRevision) throw error('conflict');
      const next = { ...row, revision: row.revision + 1, data: null, privateData: null, deleted: true };records.set(`${type}/${id}`, next);return copy(next);
    },
  };
  return { api, records, fail(id: string) { failure = id; }, resyncOnce() { resync = true; } };
}
function legacy(values: Record<string, unknown>): StorageLike {
  const map = new Map(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]));
  return { getItem: key => map.get(key) ?? null, setItem() { throw new Error('legacy writes forbidden'); }, removeItem() { throw new Error('legacy source must be preserved'); } };
}
const entry = (id: string, createdAt = 1): HistoryEntry => ({ id, createdAt, url: `https://images.example/${id}.png`, name: id, provider: 'catbox', size: 1, mime: 'image/png' });

test('config credentials and unsafe endpoint originals remain private; uploads validate the saved revision', async () => {
  const f = fixture();const store = createImagehostStore(f.api);const initial = await store.initialize();
  const config = initial.config;config.credentials.s3 = { accessKey: 'ACCESS_SECRET', secretKey: 'PASSWORD_SECRET' };config.fields.s3 = { bucket: 'public-bucket', endpoint: 'https://user:URI_SECRET@s3.example/upload?token=QUERY_SECRET' };
  await store.saveConfig(config);
  const raw = f.records.get(`${configType}/settings`)!;
  assert.ok(raw, 'configuration must be persisted in the host database');
  for (const secret of ['ACCESS_SECRET', 'PASSWORD_SECRET', 'URI_SECRET', 'QUERY_SECRET']) assert.equal(JSON.stringify(raw.data).includes(secret), false);
  assert.equal(raw.privateData.credentials.s3.secretKey, 'PASSWORD_SECRET');
  assert.equal((await store.runtimeConfig()).credentials.s3.secretKey, 'PASSWORD_SECRET');
  const before = copy(raw);await f.api.put({type:configType,id:'settings',expectedRevision:raw.revision,data:{...raw.data,config:{...raw.data.config,defaultProvider:'s3'}},privateData:raw.privateData});
  await assert.rejects(store.runtimeConfig(), (error: any) => error.code === 'conflict');
  const remote = f.records.get(`${configType}/settings`)!;
  await f.api.put({type:configType,id:'settings',expectedRevision:remote.revision,data:before.data,privateData:before.privateData});
  const reopened = createImagehostStore(f.api);const state = await reopened.initialize();
  assert.equal(state.needsLocalSetup, true);assert.deepEqual(state.config.credentials, {});
  state.config.credentials.s3 = { secretKey: 'EXPLICIT_NEW' };await reopened.saveConfig(state.config, true);
  assert.equal((await reopened.runtimeConfig()).credentials.s3.secretKey, 'EXPLICIT_NEW');
});

test('queued config saves capture immutable drafts and a conflict never borrows a new revision', async () => {
  const f = fixture();const store = createImagehostStore(f.api);const {config} = await store.initialize();
  config.settings.quality = 0.7;const saving = store.saveConfig(config);config.settings.quality = 0.1;await saving;
  assert.equal(f.records.get(`${configType}/settings`)!.data.config.settings.quality, 0.7);
  const raw = f.records.get(`${configType}/settings`)!;await f.api.put({type:configType,id:'settings',expectedRevision:raw.revision,data:raw.data,privateData:raw.privateData});
  await assert.rejects(store.saveConfig(config), (e: any) => e.code === 'conflict');
  await assert.rejects(store.saveConfig(config), (e: any) => e.code === 'conflict');
  assert.equal(f.records.get(`${configType}/settings`)!.revision, raw.revision + 1);
});

test('legacy import is retryable, create-only and preserves tombstones/source keys', async () => {
  const f = fixture();const old = defaultConfig();old.credentials.github = {token:'LEGACY_SECRET'};
  const source = legacy({[CONFIG_KEY]:old,[HISTORY_KEY]:[entry('a'),entry('b'),entry('c')]});
  f.records.set(`${imageType}/b`,{type:imageType,id:'b',revision:4,deleted:true,data:null});f.fail('c');
  const store = createImagehostStore(f.api,source);await assert.rejects(store.initialize());
  assert.equal(f.records.has(`${localType}/legacy-v1`),false);
  const first = copy(f.records.get(`${imageType}/a`));const loaded = await store.initialize();
  assert.deepEqual(f.records.get(`${imageType}/a`),first);assert.equal(f.records.get(`${imageType}/b`)!.deleted,true);
  assert.equal(loaded.config.credentials.github.token,'LEGACY_SECRET');assert.equal(f.records.has(`${localType}/legacy-v1`),true);
  assert.deepEqual((await store.listHistory()).map(item=>item.id),['a','c']);
  assert.equal(source.getItem(CONFIG_KEY),JSON.stringify(old));
});

test('history is independent records; paging resync and visible limits never delete hidden or new records', async () => {
  const f = fixture();const store = createImagehostStore(f.api);await store.initialize();
  for (let i=0;i<5;i++) await store.addHistory(entry(String(i),i));
  f.resyncOnce();assert.deepEqual((await store.listHistory(2)).map(item=>item.id),['4','3']);
  assert.equal([...f.records.values()].filter(row=>row.type===imageType&&!row.deleted).length,5);
  await f.api.put({type:imageType,id:'remote-new',expectedRevision:0,data:{version:1,entry:entry('remote-new',10)}});
  await store.clearHistory();
  assert.equal(f.records.get(`${imageType}/remote-new`)!.deleted,false);
  assert.deepEqual((await store.listHistory()).map(item=>item.id),['remote-new']);
});

test('invalid or duplicate legacy history fails before any import writes or receipt', async () => {
  const f = fixture();const store = createImagehostStore(f.api,legacy({[HISTORY_KEY]:[entry('same'),entry('same')]}));
  await assert.rejects(store.initialize());assert.equal(f.records.size,0);
});

test('unsupported hosts do not fall back to browser writes', async () => {
  const store = createImagehostStore(undefined,legacy({}));await assert.rejects(store.initialize(), (e: any)=>e.code==='unsupported');
});

test('explicit preview storage is isolated between sessions and enforces revisions', async () => {
  const {createPreviewDataApi} = await import('./mock/store.ts');
  const first = createPreviewDataApi(), second = createPreviewDataApi();
  await first.put({type:'preview',id:'x',expectedRevision:0,data:{value:1}});
  assert.equal(await second.get({type:'preview',id:'x'}),null);
  await assert.rejects(first.put({type:'preview',id:'x',expectedRevision:0,data:{value:2}}), (e:any)=>e.code==='conflict');
});

test('legacy history imports only declared result fields, never hidden tokens or arbitrary metadata', async () => {
  const f=fixture();const item={...entry('legacy'),deleteToken:'LEGACY_DELETE_SECRET',authorization:'BEARER_SECRET'};
  const store=createImagehostStore(f.api,legacy({[HISTORY_KEY]:[item]}));await store.initialize();
  const raw=f.records.get(`${imageType}/legacy`)!;
  assert.equal(JSON.stringify(raw.data).includes('LEGACY_DELETE_SECRET'),false);
  assert.equal(JSON.stringify(raw.data).includes('BEARER_SECRET'),false);
});

test('malformed legacy credential containers do not silently become a successful empty import', async () => {
  const f=fixture();const config={...defaultConfig(),credentials:['MALFORMED_SECRET']};
  await assert.rejects(createImagehostStore(f.api,legacy({[CONFIG_KEY]:config})).initialize());assert.equal(f.records.size,0);
});

test('result URL credentials and signed query originals never enter sync data, including legacy import', async () => {
  const unsafe={...entry('signed'),url:'https://alice:DOMAIN_PASSWORD@cdn.example/photo.png?signature=SIGNED_SECRET#PRIVATE_FRAGMENT',pageUrl:'https://viewer.example/photo?token=PAGE_SECRET'};
  for(const imported of [false,true]) {
    const f=fixture();const store=createImagehostStore(f.api,imported?legacy({[HISTORY_KEY]:[unsafe]}):undefined);
    await store.initialize();if(!imported)await store.addHistory(unsafe);
    const row=f.records.get(`${imageType}/signed`)!;
    assert.doesNotMatch(JSON.stringify(row.data),/DOMAIN_PASSWORD|SIGNED_SECRET|PRIVATE_FRAGMENT|PAGE_SECRET/);
    assert.equal(row.data.entry.url,'https://cdn.example/photo.png');
    assert.equal((await store.listHistory())[0].url,unsafe.url);
    row.revision++; // public replacement is not permission to reuse the old device-private URLs
    assert.equal((await store.listHistory())[0].url,'https://cdn.example/photo.png');
  }
});

test('a list captured before clear cannot restore stale live cache after clear completes', async () => {
  const f=fixture();const store=createImagehostStore(f.api);await store.initialize();await store.addHistory(entry('a'));
  const originalList=f.api.list;let release!:()=>void;let captured!:()=>void;
  const ready=new Promise<void>(resolve=>{captured=resolve;});const gate=new Promise<void>(resolve=>{release=resolve;});let delay=true;
  f.api.list=async request=>{const page=await originalList(request);if(delay){delay=false;captured();await gate;}return page;};
  const listing=store.listHistory();await ready;const clearing=store.clearHistory();
  // Allow the old implementation to complete clear before delivering its delayed terminal page.
  await new Promise<void>(resolve=>setImmediate(resolve));release();await Promise.all([listing,clearing]);
  await store.removeHistory('a'); // must not CAS an obsolete a@1 over its persisted tombstone
  assert.equal(f.records.get(`${imageType}/a`)!.deleted,true);
  assert.deepEqual(await store.listHistory(),[]);
});

test('legacy IDs obey host UTF-8/control constraints before any partial import writes', async () => {
  for(const id of ['bad\nname','界'.repeat(100)]) {
    const f=fixture();const store=createImagehostStore(f.api,legacy({[HISTORY_KEY]:[entry('good'),entry(id)]}));
    await assert.rejects(store.initialize(),(error:any)=>error.code==='invalidRequest');
    assert.equal(f.records.size,0);
  }
});

test('legacy URL parsing is validated before configuration or any history is imported', async () => {
  const f=fixture();const invalid={...entry('bad-url'),pageUrl:'not a URL'};
  await assert.rejects(createImagehostStore(f.api,legacy({[HISTORY_KEY]:[entry('good'),invalid]})).initialize());
  assert.equal(f.records.size,0);
});
