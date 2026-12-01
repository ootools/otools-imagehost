import type { DataApi, DataRecord } from '../dataStore.ts';
/** Only for the existing explicit DEV mock preview; never a production fallback. */
export function createPreviewDataApi(): DataApi {
  const rows = new Map<string, DataRecord>();
  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
  const conflict = () => Object.assign(new Error('conflict'), {code:'conflict'});
  return {
    async get({type,id}) { return clone(rows.get(`${type}/${id}`) ?? null); },
    async list({type}) { return {items:clone([...rows.values()].filter(row=>row.type===type)),next:null,after:'preview'}; },
    async put(input) {
      const key=`${input.type}/${input.id}`,old=rows.get(key);
      if((old?.revision??0)!==input.expectedRevision)throw conflict();
      if(old?.deleted)throw Object.assign(new Error('deleted'),{code:'deleted'});
      const saved={...clone(input),revision:input.expectedRevision+1,deleted:false};rows.set(key,saved);return clone(saved);
    },
    async remove({type,id,expectedRevision}) {
      const key=`${type}/${id}`,old=rows.get(key);if(!old||old.revision!==expectedRevision)throw conflict();
      const saved={...old,revision:old.revision+1,deleted:true,data:null,privateData:undefined};rows.set(key,saved);return clone(saved);
    },
  };
}
