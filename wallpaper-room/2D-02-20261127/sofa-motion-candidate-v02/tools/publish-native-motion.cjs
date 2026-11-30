const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
const motion=JSON.parse(fs.readFileSync(path.join(root,'animation/SofaGreeting-v02-final.motion3.json'),'utf8'));
// Publishing this greeting as a one-shot; native Cubism Bezier curves remain unchanged.
motion.Meta.Loop=false;
motion.FadeInTime=.18;motion.FadeOutTime=.22;
fs.writeFileSync(path.join(root,'model/runtime/SofaGreeting-v02.motion3.json'),JSON.stringify(motion,null,2));
fs.copyFileSync(path.resolve(root,'../greeting-candidate-v01/打开独立候选.cmd'),path.join(root,'打开独立候选.cmd'));
console.log(JSON.stringify({source:'Cubism PRO native CAN3 export',curves:motion.Curves.length,seconds:motion.Meta.Duration,loop:motion.Meta.Loop}));

