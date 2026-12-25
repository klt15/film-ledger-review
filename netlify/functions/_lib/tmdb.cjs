// TMDB application authentication. Never expose credentials in responses or logs.
function normalizeCredential(value){let s=String(value||'').trim();for(let i=0;i<2;i++){if((s.startsWith('"')&&s.endsWith('"'))||(s.startsWith("'")&&s.endsWith("'")))s=s.slice(1,-1).trim();s=s.replace(/^Bearer\s+/i,'').trim()}return s.replace(/\s+/g,'')}
const token=()=>normalizeCredential(process.env.TMDB_READ_TOKEN||process.env.TMDB_API_KEY||'');
function credentialMode(s){return /^[a-f0-9]{32}$/i.test(s)?'api-key':'bearer'}

const configured=()=>!!token();
const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases={'se7en|1995':['Seven'],'diabolique|1955':['Les Diaboliques'],'asilentvoicethemovie|2016':['A Silent Voice'],'drstrangeloveorhowilearnedtostopworryingandlovethebomb|1964':['Dr. Strangelove'],'birdmanortheunexpectedvirtueofignorance|2014':['Birdman']};
const names=f=>[f.title,...(aliases[norm(f.title)+'|'+f.year]||[])];
const valid=f=>f&&typeof f.title==='string'&&f.title.trim()&&f.title.length<=220&&(f.year===null||Number.isInteger(f.year)&&f.year>=1870&&f.year<=2100);
function choose(f,rows){const expected=new Set(names(f).map(norm));const match=(rows||[]).filter(m=>Number.isInteger(m.id)&&(!f.year||String(m.release_date||'').slice(0,4)===String(f.year))&&[m.title,m.original_title].some(n=>expected.has(norm(n))));const distinct=[...new Map(match.map(x=>[x.id,x])).values()];return distinct.length===1?distinct[0]:null}
function poster(p){return typeof p==='string'&&/^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(p)?'https://image.tmdb.org/t/p/w342'+p:''}
const apiPending=new Map(),apiCache=new Map();let budgetStart=Date.now(),budgetUsed=0;
async function uncachedApi(path,params={}){if(Date.now()-budgetStart>60000){budgetStart=Date.now();budgetUsed=0}if(++budgetUsed>150)throw Error('TMDB local request budget exceeded');if(!configured())throw Error('not-configured');let u=new URL('https://api.themoviedb.org/3/'+path);for(let [k,v] of Object.entries(params))u.searchParams.set(k,String(v));let headers={Accept:'application/json'},secret=token();if(credentialMode(secret)==='api-key')u.searchParams.set('api_key',secret);else headers.Authorization='Bearer '+secret;let r;try{r=await fetch(u,{headers,signal:AbortSignal.timeout(3500),redirect:'error'})}catch{throw Error('TMDB request unavailable')}if(!r.ok)throw Error('TMDB HTTP '+r.status);return r.json()}
async function api(path,params={}){const k=path+'|'+JSON.stringify(params),old=apiCache.get(k);if(old&&Date.now()-old.at<3600000)return old.data;if(apiPending.has(k))return apiPending.get(k);const task=uncachedApi(path,params).then(data=>{if(apiCache.size>=500)apiCache.delete(apiCache.keys().next().value);apiCache.set(k,{at:Date.now(),data});return data}).finally(()=>apiPending.delete(k));apiPending.set(k,task);return task}
const cache=new Map();
function getCached(k){let x=cache.get(k);if(x&&Date.now()-x.time<3600000)return x.value;cache.delete(k)}
function put(k,value){if(cache.size>=1000)cache.delete(cache.keys().next().value);cache.set(k,{time:Date.now(),value})}
async function lookup(f,details=false){const key=norm(f.title)+'|'+f.year+'|'+details;let cached=getCached(key);if(cached)return cached;
 let queries=names(f),m=null;
 if(Number.isInteger(f.tmdbId)&&f.tmdbId>0){let d=await api('movie/'+f.tmdbId,{language:'en-US'});if(d.id===f.tmdbId&&choose(f,[d]))m=d}
 if(!m){let results=await Promise.all(queries.map(query=>api('search/movie',{query,...(f.year?{primary_release_year:f.year}:{}),include_adult:false,language:'en-US'})));m=choose(f,results.flatMap(x=>x.results||[]))}if(!m)return {...f,status:'not-found',source:'tmdb'};
 let out={...f,status:'ok',source:'tmdb',tmdbId:m.id,poster:poster(m.poster_path)};
 if(details){let d=await api('movie/'+m.id,{append_to_response:'credits,watch/providers',language:'en-US'});if(d.id!==m.id)throw Error('TMDB identity mismatch');const list=a=>[...new Set((a||[]).filter(x=>typeof x==='string'&&x.trim()))].slice(0,150);
 out={...out,poster:poster(d.poster_path)||out.poster,genres:list((d.genres||[]).map(x=>x.name)),directors:list((d.credits?.crew||[]).filter(x=>x.job==='Director').map(x=>x.name)),actors:list((d.credits?.cast||[]).map(x=>x.name)),franchises:d.belongs_to_collection?.name?[d.belongs_to_collection.name.replace(/ Collection$/i,'')]:[],collectionId:d.belongs_to_collection?.id||null,directorIds:people((d.credits?.crew||[]).filter(x=>x.job==='Director')),actorIds:people(d.credits?.cast),providers:providers(d['watch/providers']?.results?.US),providerChecked:new Date().toISOString(),runtime:Number.isFinite(d.runtime)&&d.runtime>0?d.runtime:null,revenue:Number.isFinite(d.revenue)&&d.revenue>0?d.revenue:null,releaseDate:d.release_date||null};
 }put(key,out);return out
}
function people(rows){return [...new Map((rows||[]).filter(x=>Number.isInteger(x.id)&&typeof x.name==='string').map(x=>[x.id,{id:x.id,name:x.name}])).values()].slice(0,150)}
function providers(us){if(!us)return {flatrate:[],free:[],ads:[],rent:[],buy:[]};return Object.fromEntries(['flatrate','free','ads','rent','buy'].map(k=>[k,[...new Set((us[k]||[]).map(p=>p.provider_name).filter(Boolean))]]))}
function filmParts(rows){return [...new Map((rows||[]).filter(x=>Number.isInteger(x.id)&&!x.adult&&typeof x.title==='string').map(x=>[x.id,{id:x.id,title:x.title,year:Number(String(x.release_date||'').slice(0,4))||null,date:x.release_date||'',poster:poster(x.poster_path)}])).values()]}
async function filmography(kind,id){if(!['directors','actors','franchises'].includes(kind)||!Number.isInteger(id)||id<=0)throw Error('Invalid filmography');const d=await api(kind==='franchises'?'collection/'+id:'person/'+id+'/movie_credits',{language:'en-US'});let rows=kind==='franchises'?d.parts:kind==='actors'?d.cast:(d.crew||[]).filter(x=>x.job==='Director');if(!Array.isArray(rows))throw Error('Invalid filmography response');return {kind,id,films:filmParts(rows),checked:new Date().toISOString()}}
async function connection(){if(!configured())return 'not-configured';try{await api('configuration');return 'connected'}catch(e){return /HTTP (401|403)/.test(e.message)?'invalid-token':'unavailable'}}
module.exports={configured,valid,lookup,connection,choose,poster,filmography,api};
