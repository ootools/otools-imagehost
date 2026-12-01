import { CONFIG_KEY, defaultConfig, type StorageLike } from './config.ts';
import { HISTORY_KEY } from './history.ts';
import { PROVIDERS } from './providers/index.ts';
import { PROVIDER_IDS, type PluginConfig, type HistoryEntry } from './types.ts';

export interface DataRecord<T = unknown, P = unknown> {
  type: string; id: string; revision: number; deleted: boolean; data: T; privateData?: P;
}
export interface DataApi {
  get(request: {type: string; id: string}): Promise<DataRecord<any, any> | null>;
  list(request: {type: string; cursor?: string; limit?: number}): Promise<{items: DataRecord<any, any>[]; next: string | null; after: string}>;
  put(request: {type: string; id: string; expectedRevision: number; data: unknown; privateData?: unknown}): Promise<DataRecord<any, any>>;
  remove(request: {type: string; id: string; expectedRevision: number}): Promise<DataRecord<any, any>>;
}
const CONFIG = 'imagehost.config.v1', IMAGE = 'imagehost.image.v1', LOCAL = 'imagehost.local.v1';
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const object = (v: unknown): v is Record<string, any> => v !== null && typeof v === 'object' && !Array.isArray(v);
const failure = (code: string) => Object.assign(new Error(code), {code});
function validEntry(v: unknown): v is HistoryEntry {
  return object(v) && typeof v.id === 'string' && v.id.length > 0 && new TextEncoder().encode(v.id).length <= 256 && !/[\u0000-\u001f\u007f-\u009f]/.test(v.id) && typeof v.url === 'string' && /^https?:\/\//i.test(v.url)
    && typeof v.name === 'string' && PROVIDER_IDS.includes(v.provider) && typeof v.mime === 'string'
    && Number.isFinite(v.size) && v.size >= 0 && Number.isFinite(v.createdAt) && (v.pageUrl === undefined || typeof v.pageUrl === 'string');
}
function storedEntry(entry: HistoryEntry) {
  const stored:HistoryEntry=clone({id:entry.id,url:entry.url,pageUrl:entry.pageUrl,name:entry.name,provider:entry.provider,size:entry.size,mime:entry.mime,createdAt:entry.createdAt});
  const urls:Partial<Record<'url'|'pageUrl',string>>={};
  for(const key of ['url','pageUrl'] as const) {
    const raw=stored[key];if(!raw)continue;
    try {
      const parsed=new URL(raw);
      if(parsed.username||parsed.password||parsed.search||parsed.hash) {
        urls[key]=raw;parsed.username='';parsed.password='';parsed.search='';parsed.hash='';stored[key]=parsed.toString();
      }
    } catch {throw failure('invalidRequest');}
  }
  return {data:{version:1,entry:stored},privateData:{version:1,boundRevision:1,urls}};
}
function historyEntry(row:DataRecord<any,any>):HistoryEntry {
  // Validate even device-private result URLs through the same allowlisted shape.
  const entry=clone(row.data.entry) as HistoryEntry;
  if(row.privateData?.version===1&&row.privateData.boundRevision===row.revision&&object(row.privateData.urls)) {
    for(const key of ['url','pageUrl'] as const)if(typeof row.privateData.urls[key]==='string')entry[key]=row.privateData.urls[key];
  }
  return entry;
}

function normalize(v: unknown): PluginConfig {
  if (!object(v) || v.schemaVersion !== 1) throw failure('invalidRequest');
  for (const group of ['enabled','credentials','fields','settings']) if (v[group] !== undefined && !object(v[group])) throw failure('invalidRequest');
  const config = defaultConfig();
  for (const p of PROVIDERS) {
    for (const group of ['credentials','fields']) if (v[group]?.[p.id] !== undefined && !object(v[group][p.id])) throw failure('invalidRequest');
    for (const group of ['credentials','fields'] as const) {
      for (const {key} of p[group]) {
        const value = v[group]?.[p.id]?.[key];
        if (value !== undefined && typeof value !== 'string') throw failure('invalidRequest');
        if (typeof value === 'string') (config[group][p.id] ??= {})[key] = value;
      }
    }
    const enabled = v.enabled?.[p.id];
    if (enabled !== undefined && typeof enabled !== 'boolean') throw failure('invalidRequest');
    if (typeof enabled === 'boolean') config.enabled[p.id] = enabled;
  }
  for (const key of Object.keys(config.settings) as (keyof PluginConfig['settings'])[]) {
    const value = v.settings?.[key];
    if (value === undefined) continue;
    if (typeof value !== typeof config.settings[key] || (typeof value === 'number' && !Number.isFinite(value))) throw failure('invalidRequest');
    (config.settings as unknown as Record<string, unknown>)[key] = value;
  }
  if (v.defaultProvider !== undefined) {
    if (!PROVIDER_IDS.includes(v.defaultProvider)) throw failure('invalidRequest');
    config.defaultProvider = v.defaultProvider;
  }
  return config;
}
function split(input: PluginConfig) {
  const {credentials,...config} = normalize(input);
  const fields: PluginConfig['fields'] = {};
  for (const [id, values] of Object.entries(config.fields)) for (const [key, text] of Object.entries(values)) {
    if (!['endpoint','domain','uploadHost'].includes(key) || !text) continue;
    try {
      const url = new URL(text.includes('://') ? text : `https://${text}`);
      if (url.username || url.password || url.search || url.hash) {
        (fields[id] ??= {})[key] = text;url.username='';url.password='';url.search='';url.hash='';values[key]=url.toString();
      }
    } catch { (fields[id] ??= {})[key]=text;values[key]=''; }
  }
  return {data:{version:1,config}, credentials, fields};
}
function hydrate(row: DataRecord<any,any>) {
  if (row.deleted) throw failure('deleted');
  if (row.data?.version!==1 || !object(row.data.config)) throw failure('invalidRequest');
  const ready = row.privateData?.version===1 && row.privateData.boundRevision===row.revision;
  const config=normalize({...row.data.config,credentials:ready?row.privateData.credentials:{}});
  if (ready && object(row.privateData.fields)) for (const [id,fields] of Object.entries(row.privateData.fields)) if (object(fields)) config.fields[id]={...config.fields[id],...fields};
  return {config,needsLocalSetup:!ready};
}
export function hostDataApi(): DataApi | undefined {
  const data=(globalThis as unknown as {otools?:{data?:DataApi}}).otools?.data;
  return data && ['get','list','put','remove'].every(key=>typeof (data as unknown as Record<string,unknown>)[key]==='function')?data:undefined;
}
export function createImagehostStore(data: DataApi | undefined, legacy?: StorageLike) {
  let row:DataRecord<any,any>|undefined;
  let pending:Promise<unknown>=Promise.resolve();
  let history=new Map<string,DataRecord<any,any>>();
  let historyTail:Promise<unknown>=Promise.resolve();
  function historySerial<T>(work:()=>Promise<T>):Promise<T>{
    const task=historyTail.then(work);historyTail=task.then(()=>undefined,()=>undefined);return task;
  }
  const api=()=>{if(!data)throw failure('unsupported');return data;};
  async function create(type:string,id:string,value:unknown,privateData?:unknown){
    if(await api().get({type,id}))return;
    try{await api().put({type,id,data:value,privateData,expectedRevision:0});}
    catch(error){if((error as {code?:string}).code!=='conflict'||!await api().get({type,id}))throw error;}
  }
  async function migrate(){
    if(await api().get({type:LOCAL,id:'legacy-v1'}))return;
    let config=defaultConfig();let entries:HistoryEntry[]=[];
    try{
      const c=legacy?.getItem(CONFIG_KEY),h=legacy?.getItem(HISTORY_KEY);
      if(c!==null&&c!==undefined)config=normalize(JSON.parse(c));
      if(h!==null&&h!==undefined){const parsed:unknown=JSON.parse(h);if(!Array.isArray(parsed)||!parsed.every(validEntry)||new Set(parsed.map(e=>e.id)).size!==parsed.length)throw failure('invalidRequest');entries=parsed;}
    }catch{throw failure('invalidRequest');}
    const importedEntries=entries.map(storedEntry);
    const parts=split(config);
    await create(CONFIG,'settings',parts.data,{version:1,boundRevision:1,credentials:parts.credentials,fields:parts.fields});
    for(const parts of importedEntries)await create(IMAGE,parts.data.entry.id,parts.data,parts.privateData);
    await create(LOCAL,'legacy-v1',{version:1,completed:true});
  }
  async function scanHistory(limit=Number.MAX_SAFE_INTEGER):Promise<HistoryEntry[]>{
    for(let attempt=0;attempt<3;attempt++)try{
      const rows=new Map<string,DataRecord<any,any>>(),seen=new Set<string>();let cursor:string|undefined;
      do{
        const page=await api().list({type:IMAGE,cursor,limit:20});
        for(const item of page.items){if(!item.deleted&&(item.data?.version!==1||!validEntry(item.data.entry)||item.data.entry.id!==item.id))throw failure('invalidRequest');rows.set(item.id,item);}
        cursor=page.next??undefined;if(cursor&&seen.has(cursor))throw failure('invalidCursor');if(cursor)seen.add(cursor);
      }while(cursor);
      history=rows;
      return [...rows.values()].filter(r=>!r.deleted).map(historyEntry).sort((a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id)).slice(0,Math.max(1,limit));
    }catch(error){if((error as {code?:string}).code!=='resyncRequired'||attempt===2)throw error;}
    throw failure('resyncRequired');
  }
  function listHistory(limit=Number.MAX_SAFE_INTEGER){return historySerial(()=>scanHistory(limit));}
  function removeHistory(id:string){return historySerial(async()=>{const saved=history.get(id);if(saved&&!saved.deleted)history.set(id,await api().remove({type:IMAGE,id,expectedRevision:saved.revision}));});}
  return {
    async initialize(){
      await pending.catch(()=>undefined);await migrate();const loaded=await api().get({type:CONFIG,id:'settings'});if(!loaded)throw failure('storageFailed');
      const state=hydrate(loaded);row=loaded;pending=Promise.resolve();return {...state,history:await listHistory(state.config.settings.historyLimit)};
    },
    saveConfig(config:PluginConfig,confirm=false){
      const snapshot=clone(config);
      const next=pending.catch(()=>undefined).then(async()=>{
        if(!row)throw failure('unavailable');const parts=split(snapshot);
        const privateData=!hydrate(row).needsLocalSetup||confirm?{version:1,boundRevision:row.revision+1,credentials:parts.credentials,fields:parts.fields}:row.privateData;
        const saved=await api().put({type:CONFIG,id:'settings',expectedRevision:row.revision,data:parts.data,privateData});row=saved;return hydrate(saved);
      });pending=next;void next.catch(()=>undefined);return next;
    },
    async runtimeConfig(){await pending;const fresh=await api().get({type:CONFIG,id:'settings'});if(!fresh||!row||fresh.revision!==row.revision)throw failure('conflict');return hydrate(fresh).config;},
    listHistory,
    addHistory(entry:HistoryEntry){
      if(!validEntry(entry))return Promise.reject(failure('invalidRequest'));
      const parts=storedEntry(entry);
      return historySerial(async()=>{await api().put({type:IMAGE,id:parts.data.entry.id,expectedRevision:0,...parts});return scanHistory();});
    },
    removeHistory,
    clearHistory(){return historySerial(async()=>{for(const saved of [...history.values()].filter(r=>!r.deleted))history.set(saved.id,await api().remove({type:IMAGE,id:saved.id,expectedRevision:saved.revision}));});},
  };
}
