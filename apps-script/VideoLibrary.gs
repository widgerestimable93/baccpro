/**
 * baccPRO Video Library — additive Apps Script module.
 * Add these functions to API_WHITELIST in Code.gs (instructions in docs/video-library-setup.md).
 * Videos are metadata-only in Sheets. YouTube is immediately supported. Direct uploads
 * require a separately configured Cloudflare Stream account and are intentionally not
 * reported as successful until that provider is configured and confirms completion.
 */
var VIDEO_LIBRARY = {
  SHEET: 'Videos', PAGE_SIZE: 12,
  SUBJECTS: ['SVT','Chimie','Physique','Mathématiques','Philosophie','Sciences sociales','Économie','Littérature'],
  SERIES: ['SVT','SMP','SES','LLA'],
  TYPES: ['Cours complet','Explication de chapitre','Exercice corrigé','Résumé','Préparation aux examens'],
  HEADERS: ['video_id','titre','description','matiere','serie','chapitre','type','source_type','youtube_id','video_url','storage_provider','storage_file_id','thumbnail_url','duree','file_size','mime_type','statut','featured','ordre','date_creation','date_modification']
};

function _videoSheet_() {
  var ss = SpreadsheetApp.openById(CFG.SPREADSHEET_ID);
  var sh = ss.getSheetByName(VIDEO_LIBRARY.SHEET);
  if (!sh) { sh = ss.insertSheet(VIDEO_LIBRARY.SHEET); sh.appendRow(VIDEO_LIBRARY.HEADERS); sh.setFrozenRows(1); }
  if (sh.getLastRow() === 0) { sh.appendRow(VIDEO_LIBRARY.HEADERS); sh.setFrozenRows(1); }
  return sh;
}
function _videoObj_(r) {
  return {video_id:String(r[0]||''),titre:String(r[1]||''),description:String(r[2]||''),matiere:String(r[3]||''),serie:String(r[4]||''),chapitre:String(r[5]||''),type:String(r[6]||''),source_type:String(r[7]||''),youtube_id:String(r[8]||''),video_url:String(r[9]||''),storage_provider:String(r[10]||''),storage_file_id:String(r[11]||''),thumbnail_url:String(r[12]||''),duree:Number(r[13]||0),file_size:Number(r[14]||0),mime_type:String(r[15]||''),statut:String(r[16]||'DRAFT'),featured:String(r[17]).toLowerCase()==='true'||r[17]===true,ordre:Number(r[18]||0),date_creation:r[19] instanceof Date?r[19].toISOString():String(r[19]||''),date_modification:r[20] instanceof Date?r[20].toISOString():String(r[20]||'')};
}
function _videoRows_() { var sh=_videoSheet_(); return sh.getLastRow()<2?[]:sh.getRange(2,1,sh.getLastRow()-1,VIDEO_LIBRARY.HEADERS.length).getValues().map(function(r,i){return {row:i+2,item:_videoObj_(r)};}); }
function _videoById_(id) { var rows=_videoRows_(); for(var i=0;i<rows.length;i++) if(rows[i].item.video_id===String(id)) return rows[i]; return null; }
function _videoUser_(token) { var s=validateSession(token); return s&&s.success&&s.user?s.user:null; }
function _videoAdmin_(token) { var u=_videoUser_(token); return u&&(u.role==='admin'||u.role==='superadmin')?u:null; }
function _videoValid_(p) {
  if(!p||typeof p!=='object') return 'Données vidéo invalides.';
  if(String(p.titre||'').trim().length<3||String(p.titre).length>160) return 'Le titre doit contenir 3 à 160 caractères.';
  if(VIDEO_LIBRARY.SUBJECTS.indexOf(String(p.matiere||''))<0) return 'Matière invalide.';
  if(VIDEO_LIBRARY.SERIES.indexOf(String(p.serie||''))<0) return 'Série invalide.';
  if(VIDEO_LIBRARY.TYPES.indexOf(String(p.type||''))<0) return 'Type de contenu invalide.';
  if(String(p.source_type||'').toUpperCase()==='YOUTUBE') { var y=_extractYouTubeId_(p.youtube_url||p.video_url||p.youtube_id); if(!y) return 'Lien YouTube non reconnu.'; p.youtube_id=y; p.video_url='https://www.youtube.com/watch?v='+y; p.thumbnail_url='https://img.youtube.com/vi/'+y+'/hqdefault.jpg'; }
  else if(String(p.source_type||'').toUpperCase()==='UPLOAD') { if(p.storage_provider!=='CLOUDFLARE_STREAM'||!/^[a-f0-9]{32}$/i.test(String(p.storage_file_id||''))) return 'Référence Cloudflare Stream invalide.'; p.video_url='https://videodelivery.net/'+p.storage_file_id+'/manifest/video.m3u8'; p.thumbnail_url='https://videodelivery.net/'+p.storage_file_id+'/thumbnails/thumbnail.jpg'; }
  else return 'Source vidéo invalide.';
  p.source_type=String(p.source_type).toUpperCase();
  p.titre=String(p.titre).trim(); p.description=String(p.description||'').slice(0,4000); p.chapitre=String(p.chapitre||'').slice(0,160);
  p.duree=Math.max(0,Math.min(86400,Number(p.duree)||0)); p.ordre=Math.max(0,Number(p.ordre)||0); p.featured=p.featured===true;
  return '';
}
function _extractYouTubeId_(input) { var s=String(input||'').trim(), m=s.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[^A-Za-z0-9_-]|$)/); if(m) return m[1]; return /^[A-Za-z0-9_-]{11}$/.test(s)?s:''; }
function getVideos(filters) {
  try { filters=filters||{}; var page=Math.max(1,Number(filters.page)||1), q=String(filters.q||'').toLowerCase().trim();
    var chapter=String(filters.chapitre||'').toLowerCase().trim(), duration=String(filters.duree||'');
    var items=_videoRows_().map(function(x){return x.item;}).filter(function(v){var mins=v.duree/60;return v.statut==='PUBLISHED'&&(!q||(v.titre+' '+v.description+' '+v.chapitre).toLowerCase().indexOf(q)>=0)&&(!filters.matiere||v.matiere===filters.matiere)&&(!filters.serie||v.serie===filters.serie)&&(!filters.type||v.type===filters.type)&&(!chapter||v.chapitre.toLowerCase().indexOf(chapter)>=0)&&(!duration||(duration==='short'&&mins<15)||(duration==='medium'&&mins>=15&&mins<=45)||(duration==='long'&&mins>45));});
    items.sort(function(a,b){return (Number(b.featured)-Number(a.featured))||b.date_modification.localeCompare(a.date_modification)||a.ordre-b.ordre;});
    return ok({videos:items.slice((page-1)*VIDEO_LIBRARY.PAGE_SIZE,page*VIDEO_LIBRARY.PAGE_SIZE),page:page,page_size:VIDEO_LIBRARY.PAGE_SIZE,total:items.length,has_more:page*VIDEO_LIBRARY.PAGE_SIZE<items.length,filters:{matieres:VIDEO_LIBRARY.SUBJECTS,series:VIDEO_LIBRARY.SERIES,types:VIDEO_LIBRARY.TYPES}});
  } catch(e){return err('Impossible de charger la vidéothèque.');}
}
function getVideoById(id) { var x=_videoById_(id); return x&&x.item.statut==='PUBLISHED'?ok({video:x.item}):err('Vidéo introuvable.','NOT_FOUND'); }
function getAdminVideos(token) { if(!_videoAdmin_(token)) return err('Accès réservé à un administrateur.','FORBIDDEN'); return ok({videos:_videoRows_().map(function(x){return x.item;})}); }
function addVideo(payload,token) { if(!_videoAdmin_(token)) return err('Accès réservé à un administrateur.','FORBIDDEN'); var msg=_videoValid_(payload); if(msg)return err(msg,'INVALID'); var now=new Date(), id=Utilities.getUuid(); var row=[id,payload.titre,payload.description,payload.matiere,payload.serie,payload.chapitre,payload.type,payload.source_type,payload.youtube_id||'',payload.video_url||'',payload.storage_provider||'',payload.storage_file_id||'',payload.thumbnail_url||'',payload.duree||0,payload.file_size||0,payload.mime_type||'',payload.statut==='PUBLISHED'?'PUBLISHED':'DRAFT',!!payload.featured,payload.ordre||0,now,now]; _videoSheet_().appendRow(row); return ok({video:_videoObj_(row)}); }
function updateVideo(id,payload,token) { if(!_videoAdmin_(token))return err('Accès réservé à un administrateur.','FORBIDDEN'); var x=_videoById_(id); if(!x)return err('Vidéo introuvable.','NOT_FOUND'); var p=Object.assign({},x.item,payload||{}); var msg=_videoValid_(p); if(msg)return err(msg,'INVALID'); if(p.statut==='PUBLISHED'&&p.source_type==='UPLOAD'){var checked=_videoCheckReady_(p);if(!checked.ready)return err('La vidéo est encore en cours de traitement; elle reste en brouillon.','PROCESSING');p.video_url=checked.video.playback&&checked.video.playback.hls||p.video_url;p.thumbnail_url=checked.video.thumbnail||p.thumbnail_url;} var row=[x.item.video_id,p.titre,p.description,p.matiere,p.serie,p.chapitre,p.type,p.source_type,p.youtube_id||'',p.video_url||'',p.storage_provider||'',p.storage_file_id||'',p.thumbnail_url||'',p.duree||0,p.file_size||0,p.mime_type||'',p.statut==='PUBLISHED'?'PUBLISHED':(p.statut==='ARCHIVED'?'ARCHIVED':'DRAFT'),!!p.featured,p.ordre||0,x.item.date_creation,new Date()]; _videoSheet_().getRange(x.row,1,1,row.length).setValues([row]); return ok({video:_videoObj_(row)}); }
function _videoCloudflare_() { var p=PropertiesService.getScriptProperties(), account=p.getProperty('VIDEO_CF_ACCOUNT_ID'), api=p.getProperty('VIDEO_CF_API_TOKEN'); if(!/^[a-f0-9]{32}$/i.test(account||'')||!api) throw new Error('Cloudflare Stream n’est pas configuré.'); return {account:account,api:api,base:'https://api.cloudflare.com/client/v4/accounts/'+account+'/stream'}; }
function _videoCfJson_(url,method,body) { var c=_videoCloudflare_(), r=UrlFetchApp.fetch(url,{method:method||'get',headers:{Authorization:'Bearer '+c.api,'Content-Type':'application/json'},payload:body?JSON.stringify(body):undefined,muteHttpExceptions:true}); var code=r.getResponseCode(), data; try{data=JSON.parse(r.getContentText());}catch(e){data={};} if(code<200||code>=300||data.success===false) throw new Error((data.errors&&data.errors[0]&&data.errors[0].message)||'Cloudflare Stream a refusé la requête ('+code+').'); return data.result||{}; }
function _videoCheckReady_(v) { if(v.source_type!=='UPLOAD')return {ready:true}; try{var c=_videoCloudflare_();var full=_videoCfJson_(c.base+'/'+encodeURIComponent(v.storage_file_id),'get');return full.readyToStream===true?{ready:true,video:full}:{ready:false};}catch(e){return {ready:false};} }
function setVideoStatus(id,status,token) { if(!_videoAdmin_(token))return err('Accès réservé à un administrateur.','FORBIDDEN'); if(['DRAFT','PUBLISHED','ARCHIVED'].indexOf(status)<0)return err('Statut invalide.','INVALID'); var x=_videoById_(id); if(!x)return err('Vidéo introuvable.','NOT_FOUND'); var v=x.item;v.statut=status;return updateVideo(id,v,token); }
function deleteVideo(id,token) { if(!_videoAdmin_(token))return err('Accès réservé à un administrateur.','FORBIDDEN'); var x=_videoById_(id); if(!x)return err('Vidéo introuvable.','NOT_FOUND'); var shared=x.item.storage_file_id&&_videoRows_().some(function(other){return other.item.video_id!==x.item.video_id&&other.item.storage_file_id===x.item.storage_file_id;}); try{if(x.item.storage_file_id&&!shared)_videoCfJson_(_videoCloudflare_().base+'/'+encodeURIComponent(x.item.storage_file_id),'delete');}catch(e){return err('Le fichier hébergé n’a pas été supprimé : '+e.message,'STORAGE_ERROR');} _videoSheet_().deleteRow(x.row); return ok({deleted:true,filePreserved:!!shared}); }
function initializeVideoUpload(token,meta) {
  var admin=_videoAdmin_(token); if(!admin)return err('Accès réservé à un administrateur.','FORBIDDEN');
  try { meta=meta||{}; var name=String(meta.name||'').trim(), size=Number(meta.size), mime=String(meta.mime||'').toLowerCase(), head='';
    if(!name||name.length>180)return err('Nom de fichier invalide.','INVALID');
    var title=String(meta.title||'').trim(); if(title.length<3||title.length>160)return err('Le titre doit contenir de 3 à 160 caractères.','INVALID');
    if(VIDEO_LIBRARY.SUBJECTS.indexOf(String(meta.matiere||''))<0||VIDEO_LIBRARY.SERIES.indexOf(String(meta.serie||''))<0||VIDEO_LIBRARY.TYPES.indexOf(String(meta.type||''))<0)return err('Matière, série ou type de contenu invalide.','INVALID');
    var ext=(name.split('.').pop()||'').toLowerCase(), allowed=(ext==='mp4'&&mime==='video/mp4')||(ext==='webm'&&mime==='video/webm');
    if(!allowed)return err('Seuls les fichiers MP4 (video/mp4) et WebM (video/webm) sont acceptés.','INVALID_TYPE');
    var props=PropertiesService.getScriptProperties(), max=Number(props.getProperty('VIDEO_MAX_FILE_BYTES'))||524288000;
    if(!isFinite(size)||size<12||size>max)return err('Fichier trop volumineux ou vide. Limite actuelle : '+Math.floor(max/1048576)+' Mo.','INVALID_SIZE');
    try{var bytes=Utilities.base64Decode(String(meta.headerBase64||'')); for(var bi=0;bi<Math.min(bytes.length,16);bi++)head+=('0'+(bytes[bi]&255).toString(16)).slice(-2);}catch(e){return err('Signature du fichier illisible.','INVALID_FILE');}
    var signatureOk=ext==='mp4'?head.substring(8,16).indexOf('66747970')>=0:head.indexOf('1a45dfa3')===0;
    if(!signatureOk)return err('Le contenu du fichier ne correspond pas à son type déclaré.','INVALID_FILE');
    var cf=_videoCloudflare_(), duration=Number(props.getProperty('VIDEO_MAX_DURATION_SECONDS'))||3600, expiry=new Date(Date.now()+60*60*1000).toISOString();
    var enc=function(s){return Utilities.base64Encode(String(s));};
    var uploadMetadata='name '+enc(name)+',maxDurationSeconds '+enc(duration)+',expiry '+enc(expiry)+',encodingmode '+enc('previewFirst');
    var response=UrlFetchApp.fetch(cf.base+'?direct_user=true',{method:'post',headers:{Authorization:'Bearer '+cf.api,'Tus-Resumable':'1.0.0','Upload-Length':String(Math.floor(size)),'Upload-Metadata':uploadMetadata},muteHttpExceptions:true});
    var code=response.getResponseCode(), headers=response.getAllHeaders(), location=''; Object.keys(headers).forEach(function(k){if(k.toLowerCase()==='location')location=String(headers[k]);});
    if(code<200||code>=300||!location||location.indexOf('https://')!==0) return err('Cloudflare n’a pas créé de session TUS (HTTP '+code+').','STORAGE_ERROR');
    var uid=''; Object.keys(headers).forEach(function(k){if(k.toLowerCase()==='stream-media-id')uid=String(headers[k]);}); if(!uid){var m=location.match(/\/stream\/([a-f0-9]{32})(?:\?|$)/i);uid=m?m[1]:'';}
    if(!/^[a-f0-9]{32}$/i.test(uid))return err('Cloudflare a créé une session sans identifiant vidéo exploitable.','STORAGE_ERROR');
    CacheService.getScriptCache().put('VIDEO_UPLOAD_'+uid,JSON.stringify({admin:admin.id||admin.email,title:String(meta.title||name.replace(/\.(mp4|webm)$/i,'')),description:String(meta.description||'').slice(0,4000),matiere:String(meta.matiere||''),serie:String(meta.serie||''),chapitre:String(meta.chapitre||''),type:String(meta.type||''),duree:Number(meta.duree)||0,featured:meta.featured===true,ordre:Number(meta.ordre)||0,size:size,mime:mime,tokenUser:String(admin.id||admin.email)}),3600);
    return ok({uploadURL:location,uid:uid,expires:expiry,chunkSize:10485760});
  }catch(e){return err(e.message||'Erreur pendant la préparation du téléversement.','UPLOAD_INIT_FAILED');}
}
function completeVideoUpload(token,uid) {
  var admin=_videoAdmin_(token); if(!admin)return err('Accès réservé à un administrateur.','FORBIDDEN');
  try { uid=String(uid||''); if(!/^[a-f0-9]{32}$/i.test(uid))return err('Identifiant vidéo invalide.','INVALID'); var cache=CacheService.getScriptCache(), key='VIDEO_UPLOAD_'+uid, pending=cache.get(key); if(!pending)return err('Session de téléversement expirée ou déjà traitée.','UPLOAD_EXPIRED'); pending=JSON.parse(pending); if(pending.tokenUser!==String(admin.id||admin.email))return err('Cette session appartient à un autre administrateur.','FORBIDDEN');
    var cf=_videoCloudflare_(), video=_videoCfJson_(cf.base+'/'+encodeURIComponent(uid),'get');
    if(video.status&&video.status.state==='error')return err('Cloudflare n’a pas pu encoder cette vidéo.','ENCODING_FAILED');
    var playback=video.playback&&video.playback.hls||'https://videodelivery.net/'+uid+'/manifest/video.m3u8'; var p={titre:pending.title,description:pending.description,matiere:pending.matiere,serie:pending.serie,chapitre:pending.chapitre,type:pending.type,source_type:'UPLOAD',storage_provider:'CLOUDFLARE_STREAM',storage_file_id:uid,video_url:playback,thumbnail_url:video.thumbnail||'https://videodelivery.net/'+uid+'/thumbnails/thumbnail.jpg',duree:Number(video.duration)||pending.duree,file_size:pending.size,mime_type:pending.mime,featured:pending.featured,ordre:pending.ordre,statut:'DRAFT'};
    var msg=_videoValid_(p); if(msg)return err(msg,'INVALID'); var now=new Date(), id=Utilities.getUuid(), row=[id,p.titre,p.description,p.matiere,p.serie,p.chapitre,p.type,p.source_type,'',p.video_url,p.storage_provider,uid,p.thumbnail_url,p.duree,p.file_size,p.mime_type,'DRAFT',p.featured,p.ordre,now,now]; _videoSheet_().appendRow(row); cache.remove(key); return ok({video:_videoObj_(row),ready:video.readyToStream===true,message:video.readyToStream?'Téléversement terminé. La vidéo est en brouillon et prête à être publiée.':'Fichier reçu, encodage en cours. La vidéo reste en brouillon.'});
  }catch(e){return err(e.message||'Impossible de confirmer le téléversement.','UPLOAD_COMPLETE_FAILED');}
}
function cancelVideoUpload(token,uid) { var admin=_videoAdmin_(token); if(!admin)return err('Accès réservé à un administrateur.','FORBIDDEN'); try{uid=String(uid||'');var cache=CacheService.getScriptCache(),key='VIDEO_UPLOAD_'+uid,p=cache.get(key);if(!/^[a-f0-9]{32}$/i.test(uid)||!p)return err('Session de téléversement introuvable ou expirée.','NOT_FOUND');p=JSON.parse(p);if(p.tokenUser!==String(admin.id||admin.email))return err('Cette session appartient à un autre administrateur.','FORBIDDEN');_videoCfJson_(_videoCloudflare_().base+'/'+encodeURIComponent(uid),'delete');cache.remove(key);return ok({cancelled:true});}catch(e){return err(e.message||'Annulation impossible.','CANCEL_FAILED');} }

