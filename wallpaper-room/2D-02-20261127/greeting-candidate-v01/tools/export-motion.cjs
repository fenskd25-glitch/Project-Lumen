const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),context={window:{}};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(root,'greeting-motion.js'),'utf8'),context);
const action=context.window.heheGreeting,steps=Math.round(action.duration*30),ids=['ParamGreetingHead','ParamGreetingBody','ParamGreetingArm','ParamGreetingWrist'];
const Curves=ids.map(Id=>{const Segments=[0,0];for(let i=1;i<=steps;i++){const t=i/30;Segments.push(0,t,action.at(t)[Id]);}return {Target:'Parameter',Id,Segments};});
const motion={Version:3,Meta:{Duration:action.duration,Fps:30,Loop:false,AreBeziersRestricted:true,CurveCount:ids.length,TotalSegmentCount:steps*ids.length,TotalPointCount:(steps+1)*ids.length,UserDataCount:0,TotalUserDataSize:0},Curves,UserData:[]};
fs.mkdirSync(path.join(root,'animation'),{recursive:true});fs.writeFileSync(path.join(root,'animation/GuQingHe-greeting.motion3.json'),JSON.stringify(motion,null,2));console.log('Exported standard Cubism motion3: 7.8 seconds / 4 genuine parameters / 30 FPS.');
