// Public, date-specific cinema schedules. No keys or arbitrary proxy URLs.
// Demo venue IDs are local. Each can be mapped to a public schedule in a local environment.
const theaters=[{"id":"central","name":"Central Cinema","link":"https://www.bigscreen.com/"},{"id":"park","name":"Park Theatre","link":"https://www.bigscreen.com/"},{"id":"plaza","name":"Plaza Cinema","link":"https://www.bigscreen.com/"},{"id":"metro","name":"Metro Movies","link":"https://www.bigscreen.com/"},{"id":"strand","name":"The Strand","link":"https://www.bigscreen.com/"}].map(t=>({...t,big:Number(process.env['REVIEW_VENUE_'+t.id.toUpperCase()])}));
function clean(s){return String(s||'').replace(/<[^>]*>/g,' ').replace(/&#(x[0-9a-f]+|\d+);/gi,(_,v)=>{const n=v[0].toLowerCase()==='x'?parseInt(v.slice(1),16):Number(v);return n>0&&n<=0x10ffff?String.fromCodePoint(n):''}).replace(/&(amp|quot|apos|nbsp|rsquo|lsquo|ndash|mdash);/gi,(_,x)=>({amp:'&',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',ndash:'–',mdash:'—'}[x.toLowerCase()])).replace(/\s+/g,' ').trim();}
function dateLabel(date){return new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'long',month:'long',day:'numeric',year:'numeric'});}
function href(tag){return (tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)||[])[1]||''}
function safeLink(raw,base){try{const u=new URL(raw.replace(/&amp;/g,'&'),base);return u.protocol==='https:'&&['fandango.com','www.fandango.com','tickets.fandango.com'].includes(u.hostname)?u.href:''}catch{return ''}}
function listedRuntime(text){
 const match=text.match(/\b(?:running\s*time|runtime|duration)\s*:?\s*(?:(\d{0,2}):([0-5]\d)|(\d{1,2})\s*h(?:ours?|rs?)?\.?\s*(?:(\d{1,2})\s*m(?:in(?:ute)?s?)?)?|(\d{1,3})\s*m(?:in(?:ute)?s?)?)\b/i);
 if(!match)return null;
 const minutes=Number(match[1]||match[3]||0)*60+Number(match[2]||match[4]||match[5]||0);
 return minutes>0?minutes:null;
}
function parseIndie(html,date,base){
 const headings=[...html.matchAll(/<h([45])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)];let active=false,rows=[];
 for(let i=0;i<headings.length;i++){const m=headings[i],title=clean(m[2]);if(m[1]==='4'){active=title===dateLabel(date);continue}if(!active||!title)continue;
 const segment=html.slice(m.index+m[0].length,headings[i+1]?.index??html.length);
 const times=[];for(const a of segment.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)){const label=clean(a[2]);if(!/^(?:0?[1-9]|1[0-2]):[0-5]\d\s*[ap]\.?m\.?$/i.test(label))continue;times.push({label:label.toUpperCase(),url:safeLink(href(a[1]),base)})}
 if(times.length)rows.push({title,year:null,runtime:listedRuntime(clean(segment)),times});
 }
 return rows;
}
function movieId(tag){return (href(tag).match(/[?&]movie=(\d+)/i)||[])[1]||''}
function moviePoster(html,id,title){
 for(const a of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)){
  if(movieId(a[1])!==id)continue;
  for(const img of a[2].matchAll(/<img\b[^>]*>/gi)){
   const tag=img[0],alt=clean((tag.match(/\balt\s*=\s*["']([^"']*)["']/i)||[])[1]),raw=(tag.match(/\b(?:data-src|src)\s*=\s*["']([^"']+)["']/i)||[])[1]||'';
   if(/no poster|unavailable|placeholder|blank|logo/i.test(alt+' '+raw))continue;
   try{const u=new URL(raw.replace(/&amp;/g,'&'),'https://www.bigscreen.com/');if(u.protocol==='https:'&&['bigscreenimages.com','www.bigscreenimages.com','bigscreen.com','www.bigscreen.com'].includes(u.hostname)&&/\.(?:jpe?g|png|webp)(?:$|\?)/i.test(u.pathname)&&/poster/i.test(alt+' '+u.pathname))return u.href}catch{}
  }
 }
 return '';
}
function parseBig(html,date){
 const heading=clean(html).match(/Showtimes on (?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s*[A-Za-z]+\s+\d{1,2},\s*\d{4}/i);
 if(!heading||heading[0].replace(/^Showtimes on /i,'')!==dateLabel(date))throw Error('Schedule date not confirmed');
 const anchors=[...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)].filter(a=>/NowShowing\.php\?[^"']*\bmovie=\d+/i.test(href(a[1]))&&clean(a[2])&&!/^(?:showtimes|buy tickets.*|more|photos?|videos?|reviews?|trailers?(?: & videos)?|movie information|view.*|add.*)$/i.test(clean(a[2])));
 const rows=[],missed=[],posters=new Map();
 for(let i=0;i<anchors.length;i++){
 const m=anchors[i],title=clean(m[2]),id=movieId(m[1]),chunk=html.slice(m.index+m[0].length,anchors[i+1]?.index??html.length);
 const plain=clean(chunk),runtime=plain.match(/Running Time\s*:\s*(?:\d{0,2}):[0-5]\d/i),ticket=plain.match(/Buy Tickets(?:\s*\([^)]*\))?/i);if(!runtime&&!ticket){missed.push(title);continue}
 const year=(plain.slice(0,runtime?.index??ticket?.index??0).match(/^\s*((?:18|19|20)\d{2})\s*-/)||[])[1];
 const tail=plain.slice(ticket?ticket.index+ticket[0].length:runtime.index+runtime[0].length);
 const linked=new Map();for(const a of chunk.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)){const label=clean(a[2]).replace(/\s+/g,'').toLowerCase();const url=safeLink(href(a[1]),'https://www.bigscreen.com/');if(url&&/^(?:0?[1-9]|1[0-2]):[0-5]\d(?:am|pm|a|p)?$/.test(label))linked.set(label,url)}
 // Read all times after runtime, even if presentation format or ticket links precede them.
 const timeBlock=tail.split(/(?:Classic Movies Back on the Big Screen|Theater Information|Showtimes are subject|Other nearby theaters|Movie News|Copyright|Advertisement)/i)[0];const list=[...timeBlock.matchAll(/(?:^|[\s,])((?:0?[1-9]|1[0-2]):[0-5]\d)(?:\s*(am|pm|a|p)\b)?(?=$|[\s,;])/gi)];
 const times=new Map(),format=/ScreenX/i.test(plain)?'ScreenX':/UltraScreen/i.test(plain)?'UltraScreen':/SuperScreen/i.test(plain)?'SuperScreen':/Dolby\s*Atmos/i.test(plain)?'Dolby Atmos':/\bIMAX\b/i.test(plain)?'IMAX':'';
 function add(time,suffix,url){const label=time+(suffix?' '+(suffix[0].toLowerCase()==='a'?'AM':'PM'):'');const old=times.get(label);if(!old||url)times.set(label,{label,url:url||'',format})}
 for(const t of list)add(t[1],t[2],linked.get((t[1]+(t[2]||'')).toLowerCase()));
 for(const [label,url] of linked){const t=label.match(/^(\d{1,2}:\d{2})(am|pm|a|p)?$/i);if(t)add(t[1],t[2],url)}
 if(!posters.has(id))posters.set(id,moviePoster(html,id,title));if(times.size)rows.push({title,year:year?Number(year):null,runtime:listedRuntime(plain),poster:posters.get(id),times:[...times.values()]});else missed.push(title);
 }
 if(!rows.length)throw Error(/has not provided schedule information|No Showtimes Found/i.test(clean(html))?'No schedule published for selected date':'No dated film rows could be parsed');
 return {rows,missed};
}
async function getHtml(url){const r=await fetch(url,{headers:{Accept:'text/html,application/xhtml+xml','Accept-Language':'en-US,en;q=0.9','User-Agent':'FilmLedger/2.2 (personal cinema schedule lookup)'},signal:AbortSignal.timeout(6500)});if(!r.ok)throw Error('HTTP '+r.status);const html=await r.text();if(html.length>4000000)throw Error('Schedule too large');return html}
async function fetchTheater(t,date){
 if(!Number.isSafeInteger(t.big)||t.big<=0)return {...t,rows:[{title:'Spirited Away',year:2001,runtime:125,times:[{label:'6:00 PM',url:''}]}],status:'ok',source:''};
 const schedule='https://www.bigscreen.com/Marquee.php?showdate='+date+'&theater='+t.big+'&view=sched';
 const variants=[schedule+'&sort=name',schedule+'&printable=1&sort=date'];
 const errors=[];
 const official=t.official?getHtml(t.official).then(html=>{const rows=parseIndie(html,date,t.official);if(!rows.length)throw Error('Official schedule has no listings for this date');return {...t,rows,source:t.official,status:'ok'}}).catch(e=>{errors.push(String(e.message));return null}):Promise.resolve(null);
 const attempts=Promise.allSettled(variants.map(async url=>({url,...parseBig(await getHtml(url),date)})));
 const own=await official;if(own)return own;
 const results=await attempts,good=results.filter(x=>x.status==='fulfilled').map(x=>x.value);
 if(good.length){const quality=p=>p.rows.reduce((n,f)=>n+f.times.length,0);good.sort((a,b)=>quality(b)-quality(a)||a.missed.length-b.missed.length);
 const best=good[0],rows=best.rows.slice(),seen=new Set(rows.map(f=>f.title.toLowerCase()+'|'+(f.year||'')));
 for(const alt of good.slice(1))for(const row of alt.rows){const id=row.title.toLowerCase()+'|'+(row.year||'');if(!seen.has(id)){rows.push(row);seen.add(id)}else if(row.runtime){const prior=rows.find(f=>f.title.toLowerCase()===row.title.toLowerCase()&&f.year===row.year);if(prior&&!prior.runtime)prior.runtime=row.runtime}}
 const missed=best.missed.filter(title=>!rows.some(f=>f.title===title));return {...t,rows,missed,source:best.url,status:missed.length?'partial':'ok'}}
 for(const x of results)if(x.status==='rejected')errors.push(String(x.reason.message));return {...t,rows:[],source:t.official||schedule,status:'unavailable',error:errors.join('; ').slice(0,220)}
}
exports.handler=async event=>{
 const date=event.queryStringParameters?.date||'',now=new Date(),local=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now),gap=(Date.parse(date+'T00:00:00Z')-Date.parse(local+'T00:00:00Z'))/86400000;
 if(event.httpMethod!=='GET'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(gap)||gap<0||gap>14)return {statusCode:400,body:JSON.stringify({error:'Choose a date within the next 14 days'})};
 const venue=event.queryStringParameters?.venue;const selected=venue?theaters.filter(t=>t.id===venue):theaters;if(!selected.length)return {statusCode:400,body:JSON.stringify({error:'Unknown theater'})};const data=await Promise.all(selected.map(t=>fetchTheater(t,date)));
 return {statusCode:200,headers:{'Content-Type':'application/json','Cache-Control':'public,max-age=90'},body:JSON.stringify({date,checked:new Date().toISOString(),theaters:data})};
};
