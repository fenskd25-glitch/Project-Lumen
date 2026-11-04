export function classify(extension,kind){
 if(kind==='directory')return {contentClass:'unknown',contentSupported:true}
 if(['.exe','.msi','.bat','.cmd'].includes(extension))return {contentClass:'unknown',contentSupported:false}
 const groups={text:['.txt','.md','.json','.yaml','.yml','.csv','.xml','.log'],code:['.js','.ts','.jsx','.tsx','.html','.css','.py','.java','.c','.cpp','.h','.hpp','.ps1','.sh','.rs','.go'],document:['.pdf','.doc','.docx','.xls','.xlsx','.ppt','.pptx'],image:['.png','.jpg','.jpeg','.webp','.gif'],archive:['.zip','.7z','.rar']}
 const contentClass=Object.keys(groups).find(k=>groups[k].includes(extension))||'unknown';return {contentClass,contentSupported:['text','code'].includes(contentClass)}
}
