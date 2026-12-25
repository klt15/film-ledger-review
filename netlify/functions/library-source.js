// Read only public list pages. No credentials, no user-supplied URLs.
const paths=[
'official/list/letterboxds-top-500-films/','dave/list/imdb-top-250/','oscars/list/oscar-winning-films-best-picture/','brsan/list/cannes-palme-dor-winners/','000_leo/list/1-billion-club/','afi/list/afis-100-years100-movies-10th-anniversary/','sightsoundmag/list/sight-and-sounds-greatest-films-of-all-time/','gubarenko/list/1001-movies-you-must-see-before-you-die-2026/','thisisdrew/list/they-shoot-pictures-dont-they-1000-greatest-7/','thisisdrew/list/they-shoot-pictures-dont-they-21st-centurys-5/','official/list/top-250-films-by-women-directors/','official/list/top-250-films-by-black-directors/','official/list/top-250-films-with-the-most-fans/','official/list/top-250-documentary-films/','official/list/top-250-animated-films/','official/list/top-250-horror-films/'
];
const response=(status,obj,cache=false)=>({statusCode:status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...(cache?{'Netlify-CDN-Cache-Control':'public, s-maxage=3600'}:{})},body:JSON.stringify(obj)});
function posterUrl(raw){
 try{if(typeof raw!=='string'||!raw)return '';const u=new URL(raw.replace(/&amp;/g,'&'),'https://letterboxd.com');if(u.protocol!=='https:'||!['a.ltrbxd.com','s.ltrbxd.com','image.tmdb.org'].includes(u.hostname)||/placeholder|empty-poster|default|blank/i.test(u.pathname))return '';
 if(/\/(?:film-poster|t\/p)\//i.test(u.pathname))return u.href;
 if(/\/sm\/upload\//i.test(u.pathname)){const m=u.pathname.match(/-0-(\d+)-0-(\d+)-crop\./i);if(m&&Number(m[2])>Number(m[1]))return u.href;}
 }catch{}return '';
}
function attrs(tag){let o={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))o[m[1].toLowerCase()]=m[2]??m[3];return o;}

const publisherTables={8:'https://theyshootpictures.com/gf1000_all1000films_table.php',9:'https://theyshootpictures.com/21stcentury_allfilms_table.php'};
function decodeCell(s){return s.replace(/<[^>]*>/g,'').replace(/&#(x[0-9a-f]+|\d+);/gi,(_,n)=>{const v=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);return v>0&&v<=0x10ffff?String.fromCodePoint(v):''}).replace(/&(amp|quot|apos|lt|gt|nbsp|rsquo|lsquo|ndash|mdash|frac12);/gi,(_,n)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',rsquo:'’',lsquo:'‘',ndash:'–',mdash:'—',frac12:'½'}[n.toLowerCase()])).trim();}
function publisherTitle(s){let t=s.replace(/\s*\[\d{4}\]\s*$/,'').trim();return t.replace(/^(.*),\s*(The|An|A|La|Le|Les|El|Los|Las|Il|I|Un|Une|Der|Die|Das|L['’])$/i,(_,body,article)=>article+(/['’]$/.test(article)?'':' ')+body);}
function parsePublisher(html,id){
 const byRank=new Map(),duplicate=new Set(),bad=[];
 // Split on each opening row/cell tag, not on closing tags: HTML allows
 // omitted closing tags, and a wrapper table can enclose the first ranking.
 for(const chunk of html.split(/<tr\b[^>]*>/i).slice(1)){
  const row=chunk.split(/<\/tr\s*>/i)[0];
  const c=row.split(/<t[dh]\b[^>]*>/i).slice(1).map(x=>decodeCell(x.split(/<\/t[dh]\s*>/i)[0]).replace(/[\u00a0\u200b\ufeff]/g,'').trim());
  if(c.length<5)continue;
  const rankStr=c[0].replace(/,/g,'').trim();
  if(!/^\d+$/.test(rankStr))continue;
  const rank=Number(rankStr);if(rank<1||rank>1000)continue;
  const ym=c[4].match(/^(\d{4})(?:\s*[-–—]\s*(?:\d{2}|\d{4}))?$/);const year=Number(ym?.[1]);
  if(!ym||year<1870||year>2025||!c[2]){bad.push(rank);continue;}
  const item={rank,title:publisherTitle(c[2].replace(/\s*\[TV\]\s*$/i,'')),sourceTitle:c[2],year,yearLabel:c[4],director:c[3]};
  if(byRank.has(rank)&&JSON.stringify(byRank.get(rank))!==JSON.stringify(item))duplicate.add(rank);
  byRank.set(rank,item);
 }
 if(!/<t[dh]\b[^>]*>\s*(?:<[^>]+>\s*)*2025\s*(?:<\/[^>]+>\s*)*<\/t[dh]>/i.test(html))throw Error('Publisher edition could not be verified as 2026');
 const missing=Array.from({length:1000},(_,i)=>i+1).filter(n=>!byRank.has(n));
 if(missing.length||duplicate.size)throw Error('Publisher validation: '+byRank.size+'/1000; missing '+(missing.slice(0,12).join(', ')||'none')+'; duplicate '+([...duplicate].slice(0,8).join(', ')||'none')+'; invalid years '+(bad.slice(0,8).join(', ')||'none'));
 return [...byRank.values()].sort((a,b)=>a.rank-b.rank);
}
async function publisherResponse(id){
 try{const source=publisherTables[id];const r=await fetch(source,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(8500)});
 if(!r.ok)throw Error('Publisher HTTP '+r.status);
 const host=new URL(r.url).hostname;if(!['theyshootpictures.com','www.theyshootpictures.com'].includes(host))throw Error('Unexpected publisher host');
 const html=await r.text();if(html.length>3500000)throw Error('Publisher response too large');
 return response(200,{rows:parsePublisher(html,id),source,edition:2026,complete:true},true);
 }catch(e){return response(502,{error:String(e.message||'Publisher unavailable').slice(0,150)});}
}
exports.handler=async(event)=>{
 if(event.httpMethod!=='GET')return response(405,{error:'GET only'});
 const q=event.queryStringParameters||{},type=q.type||'list';
 let path;
 if(type==='publisher'){const id=Number(q.id);if(!publisherTables[id])return response(400,{error:'Unknown publisher list'});return publisherResponse(id);}
 if(type==='list'){
   const id=Number(q.id),page=Number(q.page||1);
   if(!Number.isInteger(id)||id<0||id>=paths.length||!Number.isInteger(page)||page<1||page>30)return response(400,{error:'Invalid collection or page'});
   path=paths[id]+'detail/'+(page>1?'page/'+page+'/':'');
 }else if(type==='poster'){
   if(!/^[a-z0-9-]{1,180}$/.test(q.slug||''))return response(400,{error:'Invalid film identifier'});
   path='film/'+q.slug+'/';
   if(q.title&&(q.title.length>240||!/^\d{4}$/.test(q.year||'')))return response(400,{error:'Invalid film identity'});
 }else return response(400,{error:'Unknown source'});
 try{
   const url='https://letterboxd.com/'+path;
   const r=await fetch(url,{headers:{Accept:'text/html','User-Agent':'FilmLedger/1.4 (personal list reader)'},signal:AbortSignal.timeout(8500)});
   if(!r.ok)throw Error('Source HTTP '+r.status);
   if(new URL(r.url).hostname!=='letterboxd.com'&&new URL(r.url).hostname!=='www.letterboxd.com')throw Error('Unexpected source host');
   const html=await r.text();if(html.length>2500000)throw Error('Source page too large');
   if(type==='poster'){
     const tags=(html.match(/<meta\b[^>]*>/gi)||[]).map(attrs);
     if(q.title){
       const normalize=v=>String(v||'').replace(/&amp;/gi,'&').replace(/&#(?:x27|39);|&apos;/gi,"'").replace(/&quot;/gi,'"').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
       const title=tags.find(a=>a.property==='og:title')?.content||'';
       const match=title.match(/^(.*?)\s*\((\d{4})\)/);
       if(!match||match[2]!==q.year||normalize(match[1])!==normalize(q.title))return response(200,{poster:''},true);
     }
     // Social metadata often contains a landscape backdrop; use Movie JSON-LD first.
     for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
       if(attrs(m[1]).type!=='application/ld+json')continue;
       try{
         const data=JSON.parse(m[2].trim().replace(/^\/\*\s*/,'').replace(/\s*\*\/$/,''));
         const objects=[...(Array.isArray(data)?data:[data]),...(Array.isArray(data?.['@graph'])?data['@graph']:[])];
         for(const obj of objects){
           if(![obj?.['@type']].flat().includes('Movie'))continue;
           for(const img of [obj.image].flat()){const p=posterUrl(typeof img==='string'?img:img?.url||img?.contentUrl);if(p)return response(200,{poster:p},true);}
         }
       }catch{}
     }
     for(const tag of html.match(/<img\b[^>]*>/gi)||[]){
       const a=attrs(tag);
       if(!a.class?.split(/\s+/).some(c=>c==='image'||c==='poster-image'))continue;
       const n=v=>String(v||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
       if(!q.title||![n(q.title),n(q.title)+q.year].includes(n(a.alt)))continue;
       const p=posterUrl(a['data-src'])||posterUrl(a.src);if(p)return response(200,{poster:p},true);
     }
     for(const a of tags){if(a.property==='og:image'||a.name==='twitter:image'){const p=posterUrl(a.content||'');if(p)return response(200,{poster:p},true);}}
     return response(200,{poster:'',reason:'No portrait poster found'});

   }
   if(!/film-detail|film-list-entry|data-item-slug|data-film-slug|data-postered-identifier/i.test(html))throw Error('No list markup received');
   // Send as JSON, never render upstream markup into the app.
   return response(200,{html,source:url},true);
 }catch(e){return response(502,{error:'Letterboxd: '+String(e.message||'source unavailable').slice(0,150)});}
};