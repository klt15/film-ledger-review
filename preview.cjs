// A loopback-only preview with fixture data. No API keys or deploy required.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const contentTypes = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript',
  '.png':'image/png','.webmanifest':'application/manifest+json',
  '.traineddata':'application/octet-stream'
};
const assets = new Set(['index.html','sw.js','analytics-core.js','manifest.webmanifest',
  'icon-reel-192.png','icon-reel-512.png','apple-touch-icon-reel.png']);
const venues = require('./netlify/functions/theater-showtimes.js');
for (const venue of ['CENTRAL','PARK','PLAZA','METRO','STRAND']) {
  if (process.env['REVIEW_VENUE_'+venue]) throw Error('Unset live venue overrides before starting the sample preview.');
}
const server = http.createServer(async (req,res)=>{
  function reply(code,body,type='application/json'){
    res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store'});
    res.end(typeof body==='object'&&!Buffer.isBuffer(body)?JSON.stringify(body):body);
  }
  try {
    const url = new URL(req.url,'http://127.0.0.1');
    const file=url.pathname.slice(1)||'index.html';
    if(req.method!=='GET')return reply(405,{error:'Read-only example'});
    if(assets.has(file)||/^ocr-v1\/[\w.-]+\.(js|traineddata)$/.test(file)){
      const bytes=await fs.promises.readFile(path.join(__dirname,file));
      return reply(200,bytes,contentTypes[path.extname(file)]);
    }
    const api='/.netlify/functions/';
    if(url.pathname===api+'theater-showtimes'){
      const out=await venues.handler({httpMethod:'GET',queryStringParameters:Object.fromEntries(url.searchParams)});
      return reply(out.statusCode,out.body);
    }
    if(url.pathname===api+'movie-market'){
      const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
      return reply(200,{checked:new Date().toISOString(),calendarSource:'Demo',calendar:[
        {date,title:'Rear Window',year:1954,type:'Re-release',runtime:112,url:'https://example.org/'}
      ],gross:[],forecast:[],status:{calendar:true}});
    }
    if(url.pathname===api+'letterboxd-feed')
      return reply(200,'<rss version="2.0"><channel><title>Demo</title></channel></rss>','application/rss+xml');
    if(url.pathname===api+'library-scan')return reply(200,{available:false});
    if(url.pathname.startsWith(api))return reply(200,{status:'not-configured'});
    reply(404,{error:'Not found'});
  } catch { reply(404,{error:'Preview asset unavailable'}); }
});
server.listen(4173,'127.0.0.1',()=>console.log('Film Ledger review at http://127.0.0.1:4173'));
