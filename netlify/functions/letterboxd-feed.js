// Optional feed integration. Only server-configured public profiles can be queried.
exports.handler = async function(event) {
  if (event.httpMethod !== 'GET') return {statusCode:405,body:'Method not allowed'};
  try {
    const profile=event.queryStringParameters?.profile==='viewer-b'?process.env.REVIEW_FEED_B:process.env.REVIEW_FEED_A;
    if(!profile)return {statusCode:200,headers:{'Content-Type':'application/rss+xml','Cache-Control':'no-store'},body:'<rss version="2.0"><channel><title>Demo feed</title></channel></rss>'};
    if(!/^[A-Za-z0-9_-]{1,40}$/.test(profile))return {statusCode:400,body:'Invalid review feed configuration'};
    const r = await fetch('https://letterboxd.com/'+profile+'/rss/', {
      headers:{'Accept':'application/rss+xml, application/xml, text/xml','User-Agent':'FilmLedger/1.3 (personal diary RSS reader)'},
      signal:AbortSignal.timeout(8000)
    });
    if (!r.ok) throw new Error('Letterboxd HTTP '+r.status);
    const xml=await r.text();
    if(!/<rss[\s>]/i.test(xml)||!/<channel[\s>]/i.test(xml)||xml.length>2000000) throw new Error('Unexpected RSS response');
    return {statusCode:200,headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store','Netlify-CDN-Cache-Control':'public, s-maxage=900'},body:xml};
  } catch(e) {
    return {statusCode:502,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify({error:'Letterboxd feed unavailable. Existing data retained.'})};
  }
};
