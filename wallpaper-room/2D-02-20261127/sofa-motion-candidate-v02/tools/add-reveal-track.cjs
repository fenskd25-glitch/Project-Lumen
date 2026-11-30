const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..');
const d=JSON.parse(fs.readFileSync(path.join(root,'animation/SofaGreeting-v02-native.motion3.json'),'utf8'));
const keys=[[0,0],[.68,0],[.95,1],[4.95,1],[5.4,0],[6.2,0]],Segments=[0,0];
for(let i=1;i<keys.length;i++){const[a,x]=keys[i-1],[b,y]=keys[i],t=b-a;Segments.push(1,a+t/3,x,b-t/3,y,b,y);}
d.Curves=d.Curves.filter(c=>c.Id!=='ParamSofaArmReveal');d.Curves.push({Target:'Parameter',Id:'ParamSofaArmReveal',Segments});
d.Meta.Loop=false;d.Meta.CurveCount=d.Curves.length;
d.Meta.TotalSegmentCount+=keys.length-1;d.Meta.TotalPointCount+=1+(keys.length-1)*3;
fs.writeFileSync(path.join(root,'animation/SofaGreeting-v02-repair.motion3.json'),JSON.stringify(d,null,2));
console.log('Original nine motion curves retained; one local reveal track added.');
