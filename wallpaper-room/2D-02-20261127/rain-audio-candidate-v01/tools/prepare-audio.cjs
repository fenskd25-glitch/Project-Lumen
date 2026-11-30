const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),ffmpeg='C:/Users/10790/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe';
const original=path.join(root,'audio/Rain-ezwa-original.ogg');
const decoded=spawnSync(ffmpeg,['-v','error','-i',original,'-ac','1','-ar','44100','-af','highpass=f=90,lowpass=f=8000','-f','f32le','pipe:1'],{windowsHide:true,maxBuffer:20e6});if(decoded.status!==0)throw Error(decoded.stderr.toString());
const rate=44100,cut=rate,fade=rate*3,length=decoded.stdout.length/4-2*cut,input=new Float32Array(length);
for(let i=0;i<length;i++)input[i]=decoded.stdout.readFloatLE((i+cut)*4);
const output=new Float32Array(length-fade),straight=length-2*fade;output.set(input.subarray(fade,length-fade));
for(let i=0;i<fade;i++){const t=i/(fade-1),a=Math.cos(t*Math.PI/2),b=Math.sin(t*Math.PI/2);output[straight+i]=input[length-fade+i]*a+input[i]*b;}
let square=0,peak=0;for(const v of output){square+=v*v;peak=Math.max(peak,Math.abs(v));}const scale=Math.min(.16/Math.sqrt(square/output.length),.92/peak);
const wav=Buffer.alloc(44+output.length*2);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(output.length*2,40);
for(let i=0;i<output.length;i++)wav.writeInt16LE(Math.round(output[i]*scale*32767),44+i*2);fs.writeFileSync(path.join(root,'audio/rain-loop.wav'),wav);
const info={source:'https://commons.wikimedia.org/wiki/File:Rain_(1).ogg',download:'https://upload.wikimedia.org/wikipedia/commons/0/0e/Rain_%281%29.ogg',author:'ezwa',license:'Public domain (PD-author), worldwide dedication',originalSHA1:crypto.createHash('sha1').update(fs.readFileSync(original)).digest('hex'),originalSeconds:decoded.stdout.length/4/rate,loopSeconds:output.length/rate,crossfadeSeconds:3,processing:'Trim 1 s each end, HP 90 Hz / LP 8 kHz, equal-power tail/head crossfade, level normalisation, PCM16 WAV',peak:peak*scale,rms:Math.sqrt(square/output.length)*scale,seamSampleDifference:Math.abs(output[0]-output.at(-1))*scale};
fs.writeFileSync(path.join(root,'audio/source-and-processing.json'),JSON.stringify(info,null,2));console.log(JSON.stringify(info));
