// Exercise the actual inline app with in-memory storage and no network.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const stub = new Proxy(function(){}, {
  get: (_, k) => k === Symbol.toPrimitive ? () => '' : stub,
  apply: () => stub
});
const saved = new Map();
const context = vm.createContext({
  assert, console, window: stub, document: stub, navigator: {}, history: stub,
  localStorage: {getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
  sessionStorage: stub, setTimeout: stub, setInterval: stub, matchMedia: stub,
  URL, URLSearchParams, location:{protocol:'file:',search:'',hash:''},
  fetch: async () => {throw Error('Offline test')}
});
vm.runInContext(fs.readFileSync('analytics-core.js','utf8'),context);
const html = fs.readFileSync('index.html','utf8');
const script = html.split('<script>')[1].split('</script>')[0];
vm.runInContext(script, context, {filename:'index.html'});
vm.runInContext(`{
  assert.equal(entries().length,6);
  assert.equal(avaEntries().length,4);
  assert.equal(ownedMovies.size,6);
  assert.equal(posterIndex.length,0);
  const stats = libraryDefinitions().map(d=>({d,l:libraryRows(d)}));
  const ctx = diaryContext(), report = listProgressReport(stats,ctx.sets);
  assert.equal(report.lists,16);
  assert.equal(report.entries.total,5882);
  assert.equal(report.unique.total,3425);
  for (const p of ['k','a','both','either']) {
    const totals=annualProgress(report.weights,ctx.sets,ctx,p);
    for (const unit of ['entries','unique']) {
      const r=report[unit];
      assert.equal(totals.total[unit]+totals.undated[unit],p==='either'?r.k+r.a-r.both:r[p]);
    }
  }
  for(const page of [home,discoverPage,libraryPage,diaryPage,analyticsPage,settingsPage,theatersPage,comingPage]){
    const output=page();
    assert(output.length>100,page.name);
    assert(!output.includes('NaN'),page.name);
  }
  assert(libraryPage().includes('Cumulative Total'));
  assert(annualProgress(report.weights,ctx.sets,ctx,'k').rows.length>1);
  assert(discoverResults().rows.every(f=>!f.seenAny));
  discoverMode='library';
  discoverPerson='all';
  assert.equal(discoverResults().rows.length,6);
  assert.equal(mergeDiary(entries(),entries()).length,6);
}`,context);
assert([...saved.keys()].every(k=>k.startsWith('filmledger-review-')));
console.log('Demo data, views, library, progress and storage checks passed.');
