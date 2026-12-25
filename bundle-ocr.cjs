// Serve the reader and its language model from the same protected site as the app.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const target=path.resolve('ocr-v1');
fs.mkdirSync(target,{recursive:true});
const pkg=(name)=>path.dirname(require.resolve(name+'/package.json'));
function copy(dir,name){
 const source=path.join(dir,name);
 if(fs.statSync(source).size<1000)throw Error('Missing reader file '+name);
 fs.copyFileSync(source,path.join(target,name));
}
const lib=pkg('tesseract.js'),core=pkg('tesseract.js-core');
for(const file of ['tesseract.min.js','worker.min.js'])copy(path.join(lib,'dist'),file);
for(const variant of ['','-simd','-lstm','-simd-lstm'])copy(core,'tesseract-core'+variant+'.wasm.js');
const eng=pkg('@tesseract.js-data/eng');
const folder=fs.readdirSync(eng).find(f=>f.includes('best_int')&&fs.existsSync(path.join(eng,f,'eng.traineddata.gz'))) ||'4.0.0';
const bytes=zlib.gunzipSync(fs.readFileSync(path.join(eng,folder,'eng.traineddata.gz')));
if(bytes.length<1000000)throw Error('Invalid language model');
fs.writeFileSync(path.join(target,'eng.traineddata'),bytes);
for(const [name,dir] of [['tesseract',lib],['core',core],['eng',eng]]){
 const license=fs.readdirSync(dir).find(f=>/^license/i.test(f));
 if(license)fs.copyFileSync(path.join(dir,license),path.join(target,name+'-license.txt'));
}
