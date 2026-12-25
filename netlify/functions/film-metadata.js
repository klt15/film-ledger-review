// Public film metadata. Only titles and release years are sent upstream.
const ENDPOINT='https://query.wikidata.org/sparql';
const props={P136:'genres',P57:'directors',P161:'actors',P179:'franchises'};
function queryFor(films){
 const values=films.map(f=>'('+JSON.stringify(f.title)+'@en '+f.year+')').join(' ');
 return 'SELECT DISTINCT ?title ?y ?film ?prop ?item ?itemLabel WHERE { VALUES (?title ?y) { '+values+' } ?film rdfs:label ?title; wdt:P577 ?date; wdt:P57 ?director. FILTER(YEAR(?date)=?y) FILTER EXISTS { ?film wdt:P31/wdt:P279* wd:Q11424 } VALUES (?predicate ?prop) { (wdt:P136 "P136") (wdt:P57 "P57") (wdt:P161 "P161") (wdt:P179 "P179") } ?film ?predicate ?item. SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }';
}
function parseBindings(films,bindings){
 const byKey=new Map(films.map(f=>[f.title+'|'+f.year,new Map()]));
 for(const row of bindings||[]){let k=row.title?.value+'|'+row.y?.value,m=byKey.get(k),id=row.film?.value,prop=props[row.prop?.value],name=row.itemLabel?.value,itemId=row.item?.value;if(!m||!id||!prop||!name||!itemId||/^Q\d+$/.test(name))continue;let v=m.get(id)||{genres:new Map(),directors:new Map(),actors:new Map(),franchises:new Map(),id:id.split('/').pop()};v[prop].set(itemId,name);m.set(id,v)}
 return films.map(f=>{let m=byKey.get(f.title+'|'+f.year);if(m.size!==1)return {...f,status:m.size?'ambiguous':'not-found'};let v=[...m.values()][0];return {...f,status:'ok',id:v.id,...Object.fromEntries(Object.values(props).map(p=>[p,[...new Set(v[p].values())].sort()]))}})
}
exports.handler=async event=>{
 if(event.httpMethod!=='POST')return {statusCode:405,body:'POST required'};
 let films;try{films=JSON.parse(event.body||'{}').films;if(!Array.isArray(films)||!films.length||films.length>8||!films.every(f=>f&&typeof f.title==='string'&&f.title.trim()&&f.title.length<=200&&Number.isInteger(f.year)&&f.year>=1870&&f.year<=2100))throw Error('invalid')}catch{return {statusCode:400,body:JSON.stringify({error:'Expected 1–8 film titles and years'})}}
 try{const query=queryFor(films);let res=await fetch(ENDPOINT,{method:'POST',headers:{Accept:'application/sparql-results+json','Content-Type':'application/x-www-form-urlencoded','User-Agent':'FilmLedger/2.0 (public film metadata lookup)'},body:new URLSearchParams({query,format:'json'}),signal:AbortSignal.timeout(8500)});if(!res.ok)throw Error('Wikidata HTTP '+res.status);let d=await res.json();if(!Array.isArray(d.results?.bindings))throw Error('Unexpected Wikidata response');return {statusCode:200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify({checked:new Date().toISOString(),rows:parseBindings(films,d.results.bindings)})}}catch(e){return {statusCode:502,headers:{'Content-Type':'application/json'},body:JSON.stringify({error:String(e.message||e).slice(0,160)})}}
};

// Prefer TMDB; retain Wikidata as fallback.
const tmdb=require('./_lib/tmdb.cjs'),wikiHandler=exports.handler;
exports.handler=async event=>{
 if(!tmdb.configured()||event.httpMethod!=='POST')return wikiHandler(event);
 let films;try{films=JSON.parse(event.body||'{}').films;if(!Array.isArray(films)||!films.length||films.length>8||!films.every(tmdb.valid))throw Error()}catch{return {statusCode:400,body:JSON.stringify({error:'Expected 1–8 valid film titles and years'})}}
 const found=await Promise.allSettled(films.map(f=>tmdb.lookup(f,true)));
 const rows=found.map(x=>x.status==='fulfilled'&&x.value.status==='ok'?x.value:null),missing=films.filter((f,i)=>!rows[i]);
 if(missing.length){let fallback=new Map();try{const w=await wikiHandler({...event,body:JSON.stringify({films:missing})});if(w.statusCode===200)for(const row of JSON.parse(w.body).rows||[])fallback.set(row.title+'|'+row.year,row)}catch{}
 for(let i=0;i<rows.length;i++)if(!rows[i]){let f=films[i],w=fallback.get(f.title+'|'+f.year),x=found[i];rows[i]={...(w||{...f,status:'not-found'}),source:w?.status==='ok'?'wikidata':'none',tmdbAttempted:true,tmdbUnavailable:x.status==='rejected',...(x.status==='rejected'&&!w?{status:'unavailable'}:{})}}}
 return {statusCode:200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify({checked:new Date().toISOString(),rows})}
};
