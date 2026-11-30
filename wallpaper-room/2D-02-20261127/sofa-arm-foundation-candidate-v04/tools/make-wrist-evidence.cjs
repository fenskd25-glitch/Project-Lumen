const fs=require('node:fs'),path=require('node:path'),sharp=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/sharp');
const root=path.resolve(__dirname,'..'),out=path.join(root,'wrist-fix/evidence');
(async()=>{
 const names=['raise_mid','hold','return_mid','return_late'],all=[];
 for(let i=0;i<names.length;i++)for(let j=0;j<2;j++){
  const label=j?'after':'before',input=await sharp(path.join(root,'evidence/wrist-'+label+'-'+names[i]+'.png')).extract({left:530,top:350,width:310,height:360}).flatten({background:'#302b35'}).toBuffer();
  all.push({input,left:j*310,top:i*390+30});
 }
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="620" height="1560">'+names.map((n,i)=>'<g fill="white" font-size="18" font-family="sans-serif"><text x="30" y="'+(i*390+22)+'">Before '+n+'</text><text x="340" y="'+(i*390+22)+'">After '+n+'</text></g>').join('')+'</svg>';
 all.push({input:Buffer.from(svg),left:0,top:0});
 await sharp({create:{width:620,height:1560,channels:4,background:'#302b35'}}).composite(all).png().toFile(path.join(out,'wrist-native-before-after.png'));
 console.log('Same motion, four stages, before/after actual native model crops.');
})().catch(e=>{console.error(e);process.exitCode=1;});
