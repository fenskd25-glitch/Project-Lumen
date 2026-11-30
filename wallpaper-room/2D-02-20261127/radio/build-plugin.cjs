// Keep the installed music plugin untouched. Only export its existing engine
// operations for the wallpaper's compact controls; do not replace its player.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const installed='E:/zhengshi,live2d_pet/whale-deployment/data/profiles/web/node_modules/dsh-music-player';
const source=fs.readFileSync(path.join(installed,'lib/client.js'),'utf8');
const needle='    exports.apply = apply;';
if(!source.includes(needle))throw Error('现有音乐插件的导出位置已变化，请核对版本。');
const adapter=`
    // Wallpaper adapter: actual store / audio clock / original lyric cursor.
    exports.wallpaper = {
      subscribe: fn => {listeners.add(fn);return () => listeners.delete(fn);},
      snapshot: () => ({
        currentId: store.currentId, title: store.currentName || '', artists: store.currentArtists || [],
        playing: xtabMirroring ? store.playing : !audio.paused,
        position: xtabMirroring ? store.position : audio.currentTime,
        duration: Number.isFinite(audio.duration) ? audio.duration : store.duration,
        readyState: audio.readyState, paused: audio.paused, volume: audio.volume,
        lyric: store.lyricText || '', lyricSource: store.lyricSource || '',
        lyricIndex: store.lyricCur, lyricCount: store.lyricLines.length,
        lyricLine: store.lyricLines[store.lyricCur] || null,
        queueCount: (store.qqQueue || []).length, error: store.error || '',
        prefsReady: store.prefsReady, source: store.qqSource || '', mirroring: xtabMirroring,
      }),
      control: action => {
        if(action === 'pause') { if(!xtabForward('pause')) audio.pause(); }
        else if(action === 'play' || action === 'resume') { if(!store.playing) togglePlay(); }
        else if(action === 'next') step(1);
        else if(action === 'prev') step(-1);
      },
      selectQQ: (song, queue, label) => startQQPlayback(song, queue, label),
      signal: () => {
        if(!vizAnalyser) return {rms:0,context:''};
        const samples=new Float32Array(vizAnalyser.fftSize);vizAnalyser.getFloatTimeDomainData(samples);
        return {rms:Math.sqrt(samples.reduce((sum,v)=>sum+v*v,0)/samples.length),context:vizCtx.state};
      },
      audio,
    };
`;
fs.writeFileSync(path.join(__dirname,'dsh-music-player.js'),source.replace(needle,adapter+needle));
const license=path.join(installed,'LICENSE');if(fs.existsSync(license))fs.copyFileSync(license,path.join(__dirname,'dsh-music-player-LICENSE'));
const pkg=JSON.parse(fs.readFileSync(path.join(installed,'package.json'),'utf8'));
fs.writeFileSync(path.join(__dirname,'source.json'),JSON.stringify({package:pkg.name,version:pkg.version,installed,sourceSHA256:crypto.createHash('sha256').update(source).digest('hex'),adaptation:'Only exposes original playback functions and actual state. Installed plugin unchanged.'},null,2));
console.log('Reused '+pkg.name+' '+pkg.version);
