import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';
const defaultRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function folded(value){return value.normalize('NFKC').replace(/\\u\{([0-9a-f]+)\}/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/\\u([0-9a-f]{4})/gi,(_,n)=>String.fromCharCode(parseInt(n,16))).replace(/(?:%[0-9a-f]{2})+/gi,s=>{try{return decodeURIComponent(s)}catch{return s}}).toLowerCase().replace(/[\s_.\-\u200b-\u200f\ufeff]/g,'');}
export function pathProblems(file,policy,entry={}){
 const parts=file.replaceAll('\\','/').split('/'),leaf=parts.at(-1),reasons=[];
 if(parts.some(p=>policy.blockedDirectories.includes(p)))reasons.push('blocked-directory');
 if(leaf.startsWith('.env')&&!(leaf==='.env.example'&&entry.fixtureOnly===true))reasons.push('environment-file');
 if(/^(?:\.credentials|\.git-credentials|id_rsa|id_dsa|id_ecdsa|id_ed25519)|(?:service[-_]?account|credential|authentication)[^/]*\.json$|^(?:config|credentials)$/i.test(leaf))reasons.push('authentication-file');
 if(policy.blockedExtensions.includes(path.posix.extname(leaf).toLowerCase()))reasons.push('blocked-extension');
 if(!(leaf==='.env.example'&&entry.fixtureOnly===true)&&!policy.allowedTextExtensions.includes(path.posix.extname(leaf).toLowerCase())&&!policy.allowedExtensionlessFiles.includes(leaf))reasons.push('unreviewed-file-type');
 if(parts.some(p=>p==='..')||file.startsWith('/')||/^[a-z]:/i.test(file))reasons.push('non-relative-name');
 return reasons;
}
export function textProblems(text,privatePolicy,file=''){
 const reasons=[],value=folded(text);
 if(privatePolicy.reservedNames.some(name=>value.includes(folded(name))))reasons.push('reserved-name');
 if(/(?<![A-Za-z0-9])[A-Za-z]:[\\/]|\/(?:Users|home)\/[^\s'"/]+/.test(text))reasons.push('local-path');
 if(/\b(?:sk-[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b|-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/.test(text))reasons.push('credential');
 if(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/.test(text)&&!file.startsWith('licenses/'))reasons.push('email-address');
 if(/\b(?:session|schedule)-[0-9a-f]{8}-[0-9a-f-]{20,}|\b(?:ep_|tr_)[a-z0-9]{10,}|\b(?:10|192\.168)\.\d{1,3}\.\d{1,3}\b|\b172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+\b/.test(text))reasons.push('record-or-network-identifier');
 if(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(text))reasons.push('literal-unique-identifier');
 if(/(?<!\d)1[3-9]\d{9}(?!\d)/.test(text))reasons.push('phone-shaped-literal');
 if(/(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret)["']?\s*[:=]\s*["'][A-Za-z0-9+/=_-]{24,}["']/i.test(text))reasons.push('secret-assignment');
 return reasons;
}
export function audit(root,privatePolicy){
 if(!Array.isArray(privatePolicy.reservedNames)||!privatePolicy.reservedNames.length)throw Error('A local reserved-name policy is required');
 const policy=JSON.parse(fs.readFileSync(path.join(root,'privacy/pack-policy.json'),'utf8')),manifest=JSON.parse(fs.readFileSync(path.join(root,'release-manifest.json'),'utf8'));
 if(manifest.decision!=='PASS')throw Error('Release manifest is not approved');
 const listed=new Map(manifest.files.map(e=>[e.path,e])),problems=[];let count=0;
 function visit(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(dir===root&&e.name==='.git')continue;const full=path.join(dir,e.name),rel=path.relative(root,full).replaceAll('\\','/');if(e.isSymbolicLink()){problems.push({file:rel,reason:'link-not-reviewed'});continue;}if(e.isDirectory()){visit(full);continue;}count++;const entry=listed.get(rel);if(rel!=='release-manifest.json'&&(!entry||entry.decision!=='PASS'))problems.push({file:rel,reason:'not-allowlisted'});
  const reasons=pathProblems(rel,policy,entry);const b=fs.readFileSync(full);if(b.includes(0))reasons.push('binary-not-reviewed');reasons.push(...textProblems(rel,privatePolicy),...textProblems(b.toString('utf8'),privatePolicy,rel));
  if(rel==='.env.example'&&entry?.fixtureOnly===true){for(const line of b.toString().split('\n').filter(l=>l.trim()&&!l.trim().startsWith('#'))){if(!/^[A-Z_][A-Z0-9_]*=(?:YOUR_[A-Z0-9_]+|REPLACE_ME|EXAMPLE_ONLY)$/.test(line.trim()))reasons.push('environment-example-not-placeholder');}}
  if(entry&&createHash('sha256').update(b).digest('hex')!==entry.sha256)reasons.push('digest-mismatch');for(const reason of new Set(reasons))problems.push({file:rel,reason});
 }}visit(root);
 for(const file of listed.keys())if(!fs.existsSync(path.join(root,file)))problems.push({file,reason:'missing-allowlisted-file'});
 let refs=0,historyObjects=0;
 if(fs.existsSync(path.join(root,'.git'))){const git=(...args)=>execFileSync('git',['--no-optional-locks','-C',root,...args],{encoding:'utf8',maxBuffer:64e6,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).trim();const all=git('for-each-ref','--format=%(refname)');const names=all?all.split('\n'):[];refs=names.length;
  for(const name of names)if(textProblems(name,privatePolicy).length)problems.push({file:'git-metadata',reason:'blocked-ref'});
  if(refs){const allowed=privatePolicy.allowedGitIdentities??[];const identities=git('log','--all','--format=%an%x09%ae%x09%cn%x09%ce').split('\n');for(const row of identities){const [an,ae,cn,ce]=row.split('\t');if(!allowed.some(x=>x.name===an&&x.email===ae)||!allowed.some(x=>x.name===cn&&x.email===ce))problems.push({file:'git-metadata',reason:'unapproved-author-or-committer'});}
   if(textProblems(git('log','--all','--format=%B'),privatePolicy).length)problems.push({file:'git-metadata',reason:'blocked-commit-text'});
   const objects=git('rev-list','--objects','--all').split('\n');historyObjects=objects.length;
   for(const row of objects){const sp=row.indexOf(' ');if(sp<0)continue;const oid=row.slice(0,sp),file=row.slice(sp+1),type=git('cat-file','-t',oid);
    if(type==='tree'){if(pathProblems(file,policy,listed.get(file)).some(reason=>reason!=='unreviewed-file-type')||textProblems(file,privatePolicy).length)problems.push({file:'git-history',reason:'blocked-history-path'});continue;}
    if(pathProblems(file,policy,listed.get(file)).length||textProblems(file,privatePolicy).length){problems.push({file:'git-history',reason:'blocked-history-path'});continue;}if(type!=='blob')continue;const b=execFileSync('git',['--no-optional-locks','-C',root,'cat-file','blob',oid],{maxBuffer:16e6});if(b.includes(0)||textProblems(b.toString('utf8'),privatePolicy,file).length)problems.push({file:'git-history',reason:'blocked-history-content'});}
   const tags=git('for-each-ref','--format=%(objecttype)|%(objectname)|%(taggername)|%(taggeremail)','refs/tags');for(const row of tags.split('\n').filter(Boolean)){const [type,oid,name,email]=row.split('|');if(type==='tag'&&(!allowed.some(x=>x.name===name&&'<'+x.email+'>'===email)||textProblems(git('cat-file','tag',oid),privatePolicy).length))problems.push({file:'git-metadata',reason:'unapproved-tag'});}
  }
 }
 return{passed:problems.length===0,fileCount:count,refs,historyObjects,problems};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){const args=process.argv.slice(2),policyFile=args.includes('--policy')?args[args.indexOf('--policy')+1]:process.env.LUMEN_PRIVATE_POLICY,root=args.includes('--root')?path.resolve(args[args.indexOf('--root')+1]):defaultRoot;if(!policyFile)throw Error('Supply the external local policy');const result=audit(root,JSON.parse(fs.readFileSync(policyFile,'utf8')));console.log(JSON.stringify(result));if(!result.passed)process.exitCode=1;}
