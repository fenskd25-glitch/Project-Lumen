import json,base64,subprocess,shutil,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1];out=root/'evidence'
r=json.loads((out/'C-Lively-实测.json').read_text(encoding='utf8'))
s=r['samples'];markers={m['label']:m for m in r['markers']};snap=r['snapshots']
playing=[p for p in s if p['speech']['phase']=='playing']
combined=[p for p in playing if p['ParamEyeLOpen']<.6 and p['ParamMouthOpenY']>.2 and p['ParamMouthForm']>.5]
glances=[p for p in s if p['face']['gazeReason']=='quiet-room-glance']
errors=list({p['speech']['error'] for p in s if p['speech']['error']})
start=next(e for e in r['audioEvents'] if e['type']=='playing');end=next(e for e in r['audioEvents'] if e['type']=='ended')
steps={id:max(abs(s[i][id]-s[i-1][id]) for i in range(1,len(s))) for id in ['ParamMouthForm','ParamBrowForm','ParamGaze']}
result={'at':r['at'],'source':r['source'],'isLively':r['isLively'],'durationMs':r['durationMs'],'renderSamples':len(s),'samplesPerSecond':len(s)/(r['durationMs']/1000),'parameters':r['parameterInfo'],'snapshots':snap,'transitionMaxStepPerSample':steps,'readingGaze':markers['reading-stable']['parameters']['ParamGaze'],'dialogueGaze':markers['dialogue-stable']['parameters']['ParamGaze'],'bookClickGaze':markers['book-click-stable']['parameters']['ParamGaze'],'bookClickReturnGaze':markers['book-click-returned-to-viewer']['parameters']['ParamGaze'],'returnReadingGaze':markers['return-reading-stable']['parameters']['ParamGaze'],'turnThinkingBrow':markers['turn-thinking-stable']['parameters']['ParamBrowForm'],'ttsSeconds':start['duration'],'combinedBlinkSpeechSamples':len(combined),'speechMouthRange':[min(p['ParamMouthOpenY'] for p in playing),max(p['ParamMouthOpenY'] for p in playing)],'eyeDifference':max(abs(p['ParamEyeLOpen']-p['ParamEyeROpen']) for p in s),'afterSpeechExpression':markers['restored-neutral']['face']['expression'],'afterSpeechMouthForm':markers['restored-neutral']['parameters']['ParamMouthForm'],'quietGlanceSamples':len(glances),'otherMotionRanges':{id:[min(p[id] for p in s),max(p[id] for p in s)] for id in ['ParamBreath','ParamAngleZ','ParamHairL','ParamHairR']},'errors':errors,'contextMethod':'Existing event/state fixtures replayed in the actual renderer; no Host chat turns sent.'}
assert r['isLively'] and not errors
assert abs(snap['smile']['parameters']['ParamMouthForm']-1)<.02
assert snap['thinking']['parameters']['ParamBrowForm']>.98
assert snap['wry']['parameters']['ParamMouthForm']<-.98
assert result['dialogueGaze']<.03 and result['bookClickGaze']>.95 and result['bookClickReturnGaze']<.03
assert result['returnReadingGaze']>.75 and result['turnThinkingBrow']>.65
assert len(combined)>0 and result['eyeDifference']==0
assert result['afterSpeechExpression']=='neutral' and result['afterSpeechMouthForm']<.03
idleFile=out/'C-idle-Lively-实测.json'
if idleFile.exists():
    idle=json.loads(idleFile.read_text(encoding='utf8'))
    result['idleSupplement']={key:idle[key] for key in ['durationMs','sampleCount','glanceSamples','glanceStartMs','glanceEndMs','minGaze','finalGaze']}
    assert idle['isLively'] and idle['glanceSamples']>20 and idle['minGaze']<-.25 and idle['finalGaze']>.8
(out/'C-Lively-验收.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
if '--summary-only' in sys.argv:
    print(json.dumps({'newIdleCheck':result.get('idleSupplement'),'priorCombinedChecks':'retained, not replayed'},ensure_ascii=False,indent=2));sys.exit(0)
ffmpeg=shutil.which('ffmpeg');raw=out/'C-Lively-实际画布.webm'
def run(args):subprocess.run([ffmpeg,'-hide_banner','-loglevel','error','-y',*args],check=True)
run(['-i',str(raw),'-t',str(markers['tts-request']['ms']/1000),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-crf','20','-an','-movflags','+faststart',str(out/'C-表情与视线-实机.mp4')])
(out/'C-组合检查语音.wav').write_bytes(base64.b64decode(r['clips'][0]['audioBase64']))
offset=(start['ms']-r['videoStartMs'])/1000;duration=(end['ms']-start['ms'])/1000+1.5
run(['-ss',str(offset),'-i',str(raw),'-i',str(out/'C-组合检查语音.wav'),'-t',str(duration),'-map','0:v','-map','1:a','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-crf','20','-c:a','aac','-b:a','128k','-movflags','+faststart',str(out/'C-表情眨眼口型-实机.mp4')])
example=combined[len(combined)//2]
run(['-ss',str((example['ms']-r['videoStartMs'])/1000),'-i',str(raw),'-frames:v','1',str(out/'C-Lively-combined.png')])
print(json.dumps({k:result[k] for k in ['renderSamples','samplesPerSecond','transitionMaxStepPerSample','readingGaze','dialogueGaze','bookClickGaze','bookClickReturnGaze','returnReadingGaze','ttsSeconds','combinedBlinkSpeechSamples','afterSpeechMouthForm','quietGlanceSamples','errors']},ensure_ascii=False,indent=2))
