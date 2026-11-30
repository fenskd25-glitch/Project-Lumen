const fs=require('node:fs'),path=require('node:path'),sharp=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/sharp'),root=path.resolve(__dirname,'..'),out=path.join(root,'evidence');
(async()=>{
 const names=['01-rest','02-middle','03-raised','04-return'],labels=['常态','中间动作','抬起示意','恢复持书'],inputs=[];
 for(let i=0;i<names.length;i++){const input=await sharp(path.join(out,names[i]+'.png')).resize(350,468,{fit:'contain',background:'#302b35'}).flatten({background:'#302b35'}).toBuffer();inputs.push({input,left:i*350,top:44});}
 const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="44"><rect width="1400" height="44" fill="#27232d"/>'+labels.map((s,i)=>'<text x="'+(i*350+130)+'" y="30" fill="white" font-family="Microsoft YaHei" font-size="22">'+s+'</text>').join('')+'</svg>');
 inputs.push({input:svg,left:0,top:0});await sharp({create:{width:1400,height:512,channels:4,background:'#302b35'}}).composite(inputs).png().toFile(path.join(out,'P1-four-states.png'));
 const raised=path.join(out,'03-raised.png');await sharp(raised).extract({left:510,top:285,width:300,height:390}).flatten({background:'#302b35'}).png().toFile(path.join(out,'P1-shoulder-underarm-detail.png'));
 await sharp(raised).extract({left:455,top:305,width:210,height:215}).flatten({background:'#302b35'}).png().toFile(path.join(out,'P1-wrist-detail.png'));
 const before=await sharp(path.join(out,'01-rest.png')).extract({left:440,top:285,width:350,height:390}).flatten({background:'#302b35'}).toBuffer();
 const after=await sharp(raised).extract({left:440,top:285,width:350,height:390}).flatten({background:'#302b35'}).toBuffer();
 await sharp({create:{width:700,height:390,channels:4,background:'#302b35'}}).composite([{input:before,left:0,top:0},{input:after,left:350,top:0}]).png().toFile(path.join(out,'P1-arm-before-after.png'));
 console.log('Four actual states, fixed joint crops, and before/after prepared.');
})().catch(e=>{console.error(e);process.exitCode=1;});
