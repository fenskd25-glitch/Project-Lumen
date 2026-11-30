import json,base64,subprocess,shutil,math
from pathlib import Path
root=Path(__file__).resolve().parents[1];out=root/'evidence'
r=json.loads((out/'Lively-口型实测.json').read_text(encoding='utf8'))
samples=r['samples'];segments=[]
for i,clip in enumerate(r['clips']):
    (out/f'口型实测-语音-{i+1}.wav').write_bytes(base64.b64decode(clip['audioBase64']))
    active=None
    for e in r['events']:
        if e['text']!=clip['text']:continue
        if e['type']=='playing':active=e
        elif e['type'] in ['pause','ended'] and active:
            if e['audioTime']>active['audioTime']:
                segments.append({'clip':i,'start':active['audioTime'],'end':e['audioTime'],'delayMs':max(0,round(active['ms']-r['videoStartMs']))})
            active=None
groups=[];current=[]
for s in samples:
    if s['phase']=='playing' and s['target']==0:
        current.append(s)
    else:
        if current:groups.append(current)
        current=[]
if current:groups.append(current)
gaps=[{'ms':round(g[-1]['ms']-g[0]['ms']+33.3),'mouthStart':g[0]['ParamMouthOpenY'],'mouthEnd':g[-1]['ParamMouthOpenY']} for g in groups if g[-1]['ms']-g[0]['ms']>=65]
pause=next(e for e in r['events'] if e['type']=='pause')
resume=next(e for e in r['events'] if e['type']=='playing' and e['ms']>pause['ms'])
paused=[s for s in samples if pause['ms']+200<s['ms']<resume['ms']]
ended=[e for e in r['events'] if e['type']=='ended']
afterEnd=[s for s in samples if s['ms']>ended[-1]['ms']+250]
motionRanges={id:[min(s[id] for s in samples),max(s[id] for s in samples)] for id in r['parameterInfo']}
errors=list({s['error'] for s in samples if s['error']})
result={'at':r['at'],'source':r['source'],'isLively':r['isLively'],'durationMs':r['durationMs'],'renderSamples':len(samples),'mouthParameter':r['parameterInfo']['ParamMouthOpenY'],'mouthRange':motionRanges['ParamMouthOpenY'],'clips':[{'text':c['text'],'duration':max(e['duration'] or 0 for e in r['events'] if e['text']==c['text'])} for c in r['clips']],'endedCount':len(ended),'pauseDurationMs':resume['ms']-pause['ms'],'pausedMouthMaxAfter200ms':max((s['ParamMouthOpenY'] for s in paused),default=None),'afterFinalEndMouthMaxAfter250ms':max((s['ParamMouthOpenY'] for s in afterEnd),default=None),'naturalSilentGaps':gaps,'eyeDifference':max(abs(s['ParamEyeLOpen']-s['ParamEyeROpen']) for s in samples),'motionRanges':motionRanges,'errors':errors,'audioVideoSegments':segments,'scope':'Actual native renderer and PCM TTS; no dialogue or click tests repeated. Video captures the model canvas; audio is the same played TTS aligned to recorded playing/pause clocks.'}
(out/'Lively-口型验收.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
assert r['isLively'] and len(ended)==2 and not errors
assert result['mouthRange'][1]>.7 and result['mouthRange'][0]==0
assert result['eyeDifference']==0
assert result['pausedMouthMaxAfter200ms']<.02
assert result['afterFinalEndMouthMaxAfter250ms']==0
args=[shutil.which('ffmpeg'),'-y','-i',str(out/'Lively-口型实际播放.webm')]
for i in range(len(r['clips'])):args+=['-i',str(out/f'口型实测-语音-{i+1}.wav')]
filters=[]
for j,s in enumerate(segments):
    filters.append(f"[{s['clip']+1}:a]atrim=start={s['start']}:end={s['end']},asetpts=PTS-STARTPTS,adelay={s['delayMs']}:all=1[a{j}]")
filters.append(''.join(f'[a{i}]' for i in range(len(segments)))+f'amix=inputs={len(segments)}:normalize=0[audio]')
args+=['-filter_complex',';'.join(filters),'-map','0:v','-map','[audio]','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-preset','fast','-crf','20','-c:a','aac','-b:a','128k','-movflags','+faststart',str(out/'Lively-口型同步-实际播放.mp4')]
subprocess.run(args,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
print(json.dumps({k:result[k] for k in ['renderSamples','mouthRange','clips','endedCount','pauseDurationMs','pausedMouthMaxAfter200ms','afterFinalEndMouthMaxAfter250ms','naturalSilentGaps','eyeDifference','errors']},ensure_ascii=False,indent=2))
