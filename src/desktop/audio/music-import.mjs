import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {createLocalFiles} from './local-music-files.mjs';

export function inferTitle(file) {
  return path.basename(file, path.extname(file)).split(/\s+-\s+/).at(-1).replace(/_EM$/i, '').trim();
}
export function createMusicImporter({root, indexPath, confirm}) {
  const files = createLocalFiles({root});
  let busy = false;
  return async function register(file) {
    if (busy) throw Error('IMPORT_BUSY');
    busy = true;
    let ref, sourceFiles=files, lock, lockFd, temp, copiedPath, committed=false;
    try {
      if (!['.mp3', '.flac', '.wav', '.ogg'].includes(path.extname(file).toLowerCase())) throw Error('UNSUPPORTED_AUDIO');
      const relative=path.relative(fs.realpathSync.native(root),path.resolve(file));
      const copyRequired=relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative);
      if(copyRequired){
        // Only native chooser/drop IPC can reach this importer; models cannot.
        const drive=path.parse(path.resolve(file)).root;
        if(!/^[a-z]:[\\/]/i.test(drive))throw Error('LOCAL_DRIVE_REQUIRED');
        sourceFiles=createLocalFiles({root:drive});
      }
      ref = sourceFiles.registerSelected(file, 'native-music-import');
      const selected = sourceFiles.resolve(ref.ref, 'native-music-import');
      const title = inferTitle(selected.path);
      if (!title) throw Error('TITLE_REQUIRED');
      if (!await confirm({title, path:selected.path, size:selected.size, copyRequired, destination:root})) return {status:'cancelled'};
      // A chooser/drop path is never a model argument. Revalidate after consent.
      const opened = sourceFiles.open(ref.ref, 'native-music-import');
      let sha256;
      try {
        const digest=createHash('sha256'), block=Buffer.alloc(1024*1024);let n;
        while ((n=fs.readSync(opened.fd, block, 0, block.length, null))>0) digest.update(block.subarray(0,n));
        sha256=digest.digest('hex');
        const stat=fs.fstatSync(opened.fd);
        if (stat.size!==opened.size||stat.mtimeMs!==opened.mtimeMs) throw Error('FILE_CHANGED');
      } finally { fs.closeSync(opened.fd); }
      sourceFiles.resolve(ref.ref, 'native-music-import');
      lock=indexPath+'.import-lock';lockFd=fs.openSync(lock,'wx');
      const original=fs.readFileSync(indexPath);
      const catalog=JSON.parse(original);
      if(catalog.version!==1||!Array.isArray(catalog.songs)) throw Error('LIBRARY_INVALID');
      const previousPath=catalog.songs.find(s=>path.resolve(s.path).toLowerCase()===opened.path.toLowerCase());
      if(previousPath&&previousPath.sha256!==sha256) throw Error('FILE_CHANGED');
      const same=catalog.songs.find(s=>s.sha256===sha256);
      if(same) return {status:'duplicate',title:same.title};
      const normalize=s=>String(s).normalize('NFKC').replace(/\s+/g,'').toLowerCase();
      if(catalog.songs.some(s=>normalize(s.title)===normalize(title))) throw Error('AMBIGUOUS_TITLE');
      let registeredPath=opened.path;
      if(copyRequired){
        copiedPath=path.join(fs.realpathSync.native(root),randomUUID()+path.extname(opened.path).toLowerCase());
        const input=sourceFiles.open(ref.ref,'native-music-import');let output;
        try{
          output=fs.openSync(copiedPath,'wx',0o600);
          const digest=createHash('sha256'),block=Buffer.alloc(1024*1024);let n;
          while((n=fs.readSync(input.fd,block,0,block.length,null))>0){
            digest.update(block.subarray(0,n));let offset=0;
            while(offset<n){const written=fs.writeSync(output,block,offset,n-offset);if(!written)throw Error('COPY_WRITE_FAILED');offset+=written;}
          }
          if(digest.digest('hex')!==sha256)throw Error('FILE_CHANGED');
          sourceFiles.resolve(ref.ref,'native-music-import');fs.fsyncSync(output);
        }finally{fs.closeSync(input.fd);if(output!==undefined)fs.closeSync(output);}
        // Apply the same player-side root/header checks to the new copy.
        const check=files.registerSelected(copiedPath,'native-music-import');files.revoke(check.ref,'native-music-import');
        registeredPath=copiedPath;
      }
      catalog.songs.push({title,path:registeredPath,sha256});
      temp=indexPath+'.tmp-'+randomUUID();
      const fd=fs.openSync(temp,'wx',0o600);
      try {fs.writeFileSync(fd,JSON.stringify(catalog,null,2));fs.fsyncSync(fd);} finally {fs.closeSync(fd);}
      if(!fs.readFileSync(indexPath).equals(original)) throw Error('CATALOG_DRIFT');
      fs.renameSync(temp,indexPath);temp=null;committed=true;
      const saved=JSON.parse(fs.readFileSync(indexPath));
      if(!saved.songs.some(s=>s.path===registeredPath&&s.sha256===sha256&&s.title===title)) throw Error('IMPORT_UNCONFIRMED');
      return {status:'registered',title,...(copyRequired?{importedCopy:true}:{})};
    } finally {
      if(temp&&fs.existsSync(temp))fs.unlinkSync(temp);
      if(lockFd!==undefined){fs.closeSync(lockFd);fs.unlinkSync(lock);}
      if(copiedPath&&!committed&&fs.existsSync(copiedPath))fs.unlinkSync(copiedPath);
      if(ref)sourceFiles.revoke(ref.ref,'native-music-import');
      busy=false;
    }
  };
}
