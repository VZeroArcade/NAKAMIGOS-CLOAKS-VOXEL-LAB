// Rebuild the portable browser app from reviewed, local sources. Node 20+.
'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
process.chdir(path.resolve(__dirname,'..'));
const read=file=>fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
const hash=source=>"'sha256-"+crypto.createHash('sha256').update(source).digest('base64')+"'";
const scripts=[];
let html=read('index.html').replace(/<script defer src="(src\/[\w.]+)"><\/script>/g,(_,file)=>{
  const source=read(file);
  if(/<\/script/i.test(source))throw Error('Unsafe script delimiter in '+file);
  scripts.push(source);return '';
});
if(scripts.length!==7)throw Error('Review script list before packing.');
const css=read('src/style.css'),bundle=scripts.join('\n;\n');
for(const [file,mime] of [['docs/vzero.png','image/png'],['docs/flag.svg','image/svg+xml']]){
  html=html.replace(file,'data:'+mime+';base64,'+fs.readFileSync(file).toString('base64'));
}
html=html.replace("script-src 'self'; style-src 'self'; img-src 'self' blob:",'script-src '+hash(bundle)+'; style-src '+hash(css)+'; img-src data: blob:')
 .replace('<link rel="stylesheet" href="src/style.css">','<style>'+css+'</style>')
 .replace('</body>',()=>'<script>'+bundle+'</script>\n</body>');
fs.writeFileSync('Voxel-Lab.html',html);
console.log('Built Voxel-Lab.html');
