const $=s=>document.querySelector(s)
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pad=n=>String(n).padStart(2,'0')
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
const mins=t=>+t.slice(0,2)*60+ +t.slice(3,5)
const f12=t=>{const h=+t.slice(0,2),ap=LANG==='ur'?(h<12?'صبح':'شام'):(h<12?'AM':'PM');return (h%12||12)+':'+t.slice(3,5)+' '+ap}
const COL=['#0E9F8E','#2D7FF9','#F25C54','#F4B740','#7C5CFF','#E4407B']
const S=()=>Store.get()
let view='home',filter='all',rangeDays=7,formTimes=[],editing=null,deferred=null,alarm=null,snooze={},ringT=null,titleT=null,ctx=null,swReg=null
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)

/* ---------- helpers ---------- */
function toast(m){const e=$('#toast');e.textContent=m;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),2600)}
function openModal(h,lock){$('#sheet').innerHTML=h;$('#modal').classList.add('on');$('#modal').onclick=lock?null:e=>{if(e.target.id==='modal')closeModal()}}
function closeModal(){$('#modal').classList.remove('on')}
const member=id=>S().members.find(m=>m.id===id)
const mname=id=>(member(id)||{name:'?'}).name
function dosesFor(date,f){
  const now=new Date(),nm=now.getHours()*60+now.getMinutes(),td=dstr(now),out=[]
  for(const m of S().medicines){
    if(m.active===false||(f!=='all'&&m.member_id!==f)||(m.start_date&&date<m.start_date)||(m.end_date&&date>m.end_date))continue
    for(const time of m.times){
      const log=S().logs.find(l=>l.medicine_id===m.id&&l.scheduled_for===date&&l.time===time);let st
      if(log)st=log.status;else if(date<td)st='missed';else if(date>td)st='upcoming';else{const d=nm-mins(time);st=d<0?'upcoming':d<=60?'due':'missed'}
      out.push({m,time,date,st})}}
  return out.sort((a,b)=>a.time<b.time?-1:1)
}
const daysLeft=m=>m.times.length?Math.floor(m.stock/m.times.length):0
const expDays=m=>m.expiry?Math.ceil((new Date(m.expiry+'T00:00:00')-new Date(dstr(new Date())+'T00:00:00'))/864e5):null
const colorOf=m=>COL[Math.max(0,S().medicines.findIndex(x=>x.id===m.id))%COL.length]
function stockAlerts(f){
  const a=[];for(const m of S().medicines){if(m.active===false||(f!=='all'&&m.member_id!==f))continue
    if(daysLeft(m)<=(m.low_stock_days??3))a.push({c:'w',txt:t('lowStockMsg',{m:m.name})+' ('+t('daysLeft',{n:daysLeft(m)})+')'})
    const e=expDays(m);if(e!==null&&e<0)a.push({c:'d',txt:m.name+': '+t('expired')});else if(e!==null&&e<=30)a.push({c:'w',txt:m.name+': '+t('expiresIn',{n:e})})}
  return a
}

/* ---------- views ---------- */
function ring(a,b){const r=46,c=2*Math.PI*r;return `<div class="ring"><svg width="104" height="104"><circle class="bg" cx="52" cy="52" r="${r}"/><circle class="fg" cx="52" cy="52" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c*(1-(b?a/b:0))}"/></svg><b>${a}/${b}</b></div>`}
function chips(){const ms=S().members;if(ms.length<2)return '';return `<div class="chips" style="margin-bottom:14px"><button class="chip ${filter==='all'?'on':''}" onclick="setFilter('all')">${t('all')}</button>${ms.map(m=>`<button class="chip ${filter===m.id?'on':''}" onclick="setFilter('${m.id}')">${esc(m.name)}</button>`).join('')}</div>`}
function setFilter(f){filter=f;render()}
function doseRow(d,withMember){
  const k=`'${d.m.id}','${d.date}','${d.time}'`
  const act=d.st==='taken'?`<span class="tag ok">${t('taken')} ✓</span>`:d.st==='skipped'?`<span class="tag no">${t('skipped')}</span>`:d.st==='upcoming'?`<span class="tag wait">${t('upcoming')}</span>`:
   `<div><span class="tag ${d.st==='due'?'warn':'no'}">${t(d.st==='due'?'due':'missed')}</span><div style="margin-top:6px"><button class="btn" onclick="log(${k},'taken')">${t(d.st==='due'?'markTaken':'lateTaken')}</button> <button class="btn gh" onclick="log(${k},'skipped')">${t('markSkip')}</button></div></div>`
  return `<div class="row"><div class="time">${f12(d.time)}</div><div class="pill" style="background:${colorOf(d.m)}">💊</div><div class="t"><b>${esc(d.m.name)}</b><small>${withMember?esc(mname(d.m.member_id))+' · ':''}${esc(d.m.instructions||'')}</small></div>${act}</div>`
}
function vHome(){
  const td=dstr(new Date()),ds=dosesFor(td,filter),taken=ds.filter(d=>d.st==='taken').length,nxt=ds.find(d=>d.st==='upcoming'||d.st==='due')
  const al=stockAlerts(filter),miss=[]
  for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()-i);miss.push(...dosesFor(dstr(d),filter).filter(x=>x.st==='missed'))}
  const multi=S().members.length>1
  return `${chips()}
  <div class="card hero">${ring(taken,ds.length)}<div><h2>${t('hello',{n:esc(S().profile.name)})}</h2><p>${t('progress')}: ${t('doses',{a:taken,b:ds.length})}</p></div></div>
  <div class="card next"><div style="font-size:38px">⏰</div><div><small>${t('nextDose')}</small><div class="big" id="cd">${nxt?f12(nxt.time):'—'}</div><b>${nxt?esc(nxt.m.name):t('noNext')}</b>${nxt&&multi?' · '+esc(mname(nxt.m.member_id)):''}</div></div>
  <div class="card"><h3>${t('today')}</h3>${ds.length?ds.map(d=>doseRow(d,multi)).join(''):`<div class="empty">${t('nothingToday')}<br><br><button class="btn" onclick="go('meds');medForm()">${t('addMedicine')}</button></div>`}</div>
  <div class="grid2"><div class="card"><h3>${t('alerts')}</h3>${al.length?al.map(a=>`<div class="alert ${a.c}">${esc(a.txt)}</div>`).join(''):`<div class="empty">${t('noAlerts')}</div>`}</div>
  <div class="card"><h3>${t('missedHistory')}</h3>${miss.length?miss.slice(0,6).map(d=>`<div class="row"><div class="t"><b>${esc(d.m.name)}</b><small>${d.date} · ${f12(d.time)}${multi?' · '+esc(mname(d.m.member_id)):''}</small></div><button class="btn gh" onclick="log('${d.m.id}','${d.date}','${d.time}','taken')">${t('lateTaken')}</button></div>`).join('')+`<div class="note">${t('missedNote')}</div>`:`<div class="empty">${t('noMissed')}</div>`}</div></div>
  <div class="note"><b>${t('safetyTitle')}:</b> ${t('safetyText')}</div>`
}
function vMeds(){
  const ms=S().members
  let h=`<div class="chips" style="justify-content:space-between;margin-bottom:12px"><h2 style="margin:0">${t('meds')}</h2><button class="btn" onclick="medForm()">+ ${t('addMedicine')}</button></div>`
  if(!S().medicines.length)return h+`<div class="card empty">${t('noMeds')}</div>`
  for(const m of ms){const list=S().medicines.filter(x=>x.member_id===m.id);if(!list.length)continue
    h+=`<div class="card"><h3>${esc(m.name)} <small style="color:var(--mut);font-weight:600">${t('medsCount',{n:list.length})}</small></h3>${list.map(x=>`<div class="row"><div class="pill" style="background:${colorOf(x)}">💊</div><div class="t"><b>${esc(x.name)}</b><small>${esc(x.instructions||'')}</small><small>${x.times.map(f12).join(' · ')}</small></div><button class="btn gh" onclick="medForm('${x.id}')">${t('edit')}</button><button class="btn co" onclick="delMed('${x.id}')">✕</button></div>`).join('')}</div>`}
  return h
}
function vStock(){
  const list=[...S().medicines].filter(m=>filter==='all'||m.member_id===filter).sort((a,b)=>daysLeft(a)-daysLeft(b))
  return `${chips()}<h2 style="margin:0 0 12px">${t('stockList')}</h2>`+(list.length?list.map(m=>{
    const dl=daysLeft(m),e=expDays(m),low=dl<=(m.low_stock_days??3),c=low?'var(--co)':colorOf(m)
    return `<div class="card"><div class="row" style="border:0;padding:0"><div class="pill" style="background:${colorOf(m)}">💊</div><div class="t"><b>${esc(m.name)}</b><small>${esc(mname(m.member_id))}</small></div>${low?`<span class="tag no">${t('low')}</span>`:''}</div>
    <div class="bar" style="margin:12px 0 6px"><i style="width:${Math.min(100,dl*5)}%;background:${c}"></i></div>
    <div class="chips" style="justify-content:space-between"><small>${t('qty')}: <b>${m.stock}</b> · ${t('daysLeft',{n:dl})}</small><small>${e===null?'':e<0?`<span class="tag no">${t('expired')}</span>`:e<=30?`<span class="tag warn">${t('expiresIn',{n:e})}</span>`:t('expiry')+': '+m.expiry}</small></div>
    <div class="acts"><button class="btn" onclick="refillForm('${m.id}')">+ ${t('refill')}</button><button class="btn gh" onclick="medForm('${m.id}')">${t('edit')}</button></div></div>`}).join(''):`<div class="card empty">${t('noMeds')}</div>`)
}
function vReports(){
  const rows=[];for(let i=0;i<rangeDays;i++){const d=new Date();d.setDate(d.getDate()-i);const ds=dstr(d);rows.push({date:ds,list:dosesFor(ds,filter).filter(x=>x.st==='taken'||x.st==='skipped'||x.st==='missed')})}
  const all=rows.flatMap(r=>r.list),c=s=>all.filter(x=>x.st===s).length,tk=c('taken'),sk=c('skipped'),ms=c('missed'),tot=tk+sk+ms,pct=tot?Math.round(tk/tot*100):0
  const chart=[...rows].reverse().map(r=>{const tt=r.list.length,k=r.list.filter(x=>x.st==='taken').length;return `<div><div class="c"><i style="height:${tt?Math.max(6,k/tt*100):3}%;opacity:${tt?1:.25}"></i></div>${rangeDays===7?r.date.slice(8):(+r.date.slice(8))%5===0?r.date.slice(8):''}</div>`}).join('')
  const per=S().medicines.filter(m=>filter==='all'||m.member_id===filter).map(m=>{const l=all.filter(x=>x.m.id===m.id),k=l.filter(x=>x.st==='taken').length;return l.length?{m,k,n:l.length}:null}).filter(Boolean)
  const hist=all.sort((a,b)=>a.date===b.date?(a.time<b.time?1:-1):(a.date<b.date?1:-1)).slice(0,40)
  return `${chips()}<div class="chips" style="margin-bottom:12px"><button class="chip ${rangeDays===7?'on':''}" onclick="rangeDays=7;render()">${t('week')}</button><button class="chip ${rangeDays===30?'on':''}" onclick="rangeDays=30;render()">${t('month')}</button></div>
  <div class="card"><div class="stats"><div><b>${pct}%</b><small>${t('adherence')}</small></div><div><b>${tk}</b><small>${t('taken')}</small></div><div><b>${sk}</b><small>${t('skipped')}</small></div><div><b>${ms}</b><small>${t('missed')}</small></div></div></div>
  <div class="card"><div class="chart" dir="ltr">${chart}</div></div>
  <div class="card"><h3>${t('perMed')}</h3>${per.length?per.map(p=>`<div style="margin-bottom:12px"><div class="chips" style="justify-content:space-between"><b>${esc(p.m.name)}</b><small>${Math.round(p.k/p.n*100)}% (${p.k}/${p.n})</small></div><div class="bar"><i style="width:${p.k/p.n*100}%;background:${colorOf(p.m)}"></i></div></div>`).join(''):`<div class="empty">${t('noHistory')}</div>`}</div>
  <div class="card"><h3>${t('history')}</h3>${hist.length?hist.map(d=>`<div class="row"><div class="t"><b>${esc(d.m.name)}</b><small>${d.date} · ${f12(d.time)} · ${esc(mname(d.m.member_id))}</small></div><span class="tag ${d.st==='taken'?'ok':d.st==='skipped'?'wait':'no'}">${t(d.st)}</span></div>`).join(''):`<div class="empty">${t('noHistory')}</div>`}</div>`
}
function vFamily(){
  const td=dstr(new Date())
  return `<div class="chips" style="justify-content:space-between;margin-bottom:12px"><h2 style="margin:0">${t('overview')}</h2><button class="btn" onclick="memberForm()">+ ${t('addMember')}</button></div>`+
  (S().members.length?S().members.map(m=>{const ds=dosesFor(td,m.id),k=ds.filter(d=>d.st==='taken').length,n=S().medicines.filter(x=>x.member_id===m.id).length
   return `<div class="card"><div class="row" style="border:0;padding:0"><div class="pill" style="background:var(--p)">${esc(m.name.slice(0,1).toUpperCase())}</div><div class="t"><b>${esc(m.name)}</b><small>${esc(m.relation||'')} · ${t('medsCount',{n})}</small></div><button class="btn gh" onclick="memberForm('${m.id}')">${t('edit')}</button></div>
   <div class="bar" style="margin:12px 0 6px"><i style="width:${ds.length?k/ds.length*100:0}%;background:var(--p)"></i></div><small>${t('doses',{a:k,b:ds.length})}</small>${m.notify_caregiver&&m.caregiver_email?`<div class="note">✉️ ${esc(m.caregiver_email)}</div>`:''}</div>`}).join(''):`<div class="card empty">${t('noMembers')}</div>`)
}

/* ---------- forms ---------- */
function field(id,label,val,extra=''){return `<label>${label}</label><input id="${id}" value="${esc(val)}" ${extra}><div class="err" id="e_${id}"></div>`}
function medForm(id){
  if(!S().members.length){toast(t('eMember'));go('family');return}
  const m=id?S().medicines.find(x=>x.id===id):{member_id:filter!=='all'?filter:S().members[0].id,name:'',instructions:'',times:[],start_date:dstr(new Date()),end_date:'',stock:30,low_stock_days:3,expiry:'',notes:''}
  editing=m;formTimes=[...m.times]
  openModal(`<h2>${id?t('edit'):t('addMedicine')}</h2>
  <label>${t('member')}</label><select id="f_member">${S().members.map(x=>`<option value="${x.id}" ${x.id===m.member_id?'selected':''}>${esc(x.name)}</option>`).join('')}</select>
  ${field('f_name',t('name'),m.name,'maxlength="60"')}${field('f_instr',t('instr'),m.instructions,`maxlength="160" placeholder="${t('instrHint')}"`)}
  <label>${t('times')}</label><div class="chips" id="f_times"></div><div class="chips" style="margin-top:8px"><input id="f_time" type="time" value="08:00" style="width:140px"><button class="btn gh" onclick="addTime()">+ ${t('addTime')}</button></div><div class="err" id="e_f_times"></div>
  <div class="two"><div>${field('f_start',t('startDate'),m.start_date,'type="date"')}</div><div>${field('f_end',t('endDate'),m.end_date||'','type="date"')}</div></div>
  <div class="two"><div>${field('f_stock',t('qty'),m.stock,'type="number" min="0" max="9999"')}</div><div>${field('f_low',t('lowDays'),m.low_stock_days??3,'type="number" min="0" max="60"')}</div></div>
  ${field('f_exp',t('expiry'),m.expiry||'','type="date"')}${field('f_notes',t('notes'),m.notes||'','maxlength="200"')}
  <div class="note">${t('safetyText')}</div>
  <div class="acts"><button class="btn gh" onclick="closeModal()">${t('cancel')}</button><button class="btn" onclick="saveMed()">${t('save')}</button></div>`)
  drawTimes()
}
function drawTimes(){const e=$('#f_times');if(e)e.innerHTML=formTimes.map((x,i)=>`<span class="chip on" onclick="formTimes.splice(${i},1);drawTimes()">${f12(x)} ✕</span>`).join('')}
function addTime(){const v=$('#f_time').value;if(v&&!formTimes.includes(v)){formTimes.push(v);formTimes.sort();drawTimes()}}
function saveMed(){
  const v=id=>$('#'+id).value.trim(),errs={}
  const name=v('f_name'),stock=v('f_stock'),low=v('f_low'),st=v('f_start'),en=v('f_end'),ex=v('f_exp')
  if(!name)errs.f_name=t('eName');if(!formTimes.length)errs.f_times=t('eTimes')
  if(!/^\d{1,4}$/.test(stock))errs.f_stock=t('eStock');if(en&&st&&en<st)errs.f_end=t('eDates')
  document.querySelectorAll('.err').forEach(e=>e.textContent='');document.querySelectorAll('input.bad').forEach(e=>e.classList.remove('bad'))
  for(const k in errs){$('#e_'+k).textContent=errs[k];const i=$('#'+k);i&&i.classList.add('bad')}
  if(Object.keys(errs).length)return
  Store.saveMedicine({...editing,member_id:$('#f_member').value,name,instructions:v('f_instr'),times:[...formTimes],start_date:st||dstr(new Date()),end_date:en||null,stock:+stock,low_stock_days:Math.min(60,+low||0),expiry:ex||null,notes:v('f_notes'),color:editing.color||COL[0],active:true})
  closeModal();toast(t('synced'))
}
function delMed(id){if(confirm(t('confirmDel')))Store.removeMedicine(id)}
function refillForm(id){const m=S().medicines.find(x=>x.id===id);openModal(`<h2>${t('refill')}: ${esc(m.name)}</h2>${field('r_qty',t('addHow'),30,'type="number" min="1" max="9999"')}<div class="acts"><button class="btn gh" onclick="closeModal()">${t('cancel')}</button><button class="btn" onclick="doRefill('${id}')">${t('save')}</button></div>`)}
function doRefill(id){const q=$('#r_qty').value.trim();if(!/^\d{1,4}$/.test(q)||+q<1){$('#e_r_qty').textContent=t('eStock');return}const m=S().medicines.find(x=>x.id===id);Store.saveMedicine({...m,stock:m.stock+ +q});closeModal();toast(t('synced'))}
function memberForm(id){
  const m=id?member(id):{name:'',relation:'',caregiver_email:'',notify_caregiver:false};editing=m
  openModal(`<h2>${id?t('editMember'):t('addMember')}</h2>${field('m_name',t('name'),m.name,'maxlength="40"')}${field('m_rel',t('relation'),m.relation||'','maxlength="30"')}${field('m_mail',t('caregiverEmail'),m.caregiver_email||'','type="email" maxlength="80"')}
  <label style="display:flex;gap:8px;align-items:center;text-transform:none"><input type="checkbox" id="m_notify" style="width:20px;height:20px" ${m.notify_caregiver?'checked':''}> ${t('notifyCaregiver')}</label><div class="note">${t('caregiverNote')}</div>
  <div class="acts">${id&&S().members.length>1?`<button class="btn co" onclick="delMember('${id}')">${t('del')}</button>`:''}<button class="btn gh" onclick="closeModal()">${t('cancel')}</button><button class="btn" onclick="saveMember()">${t('save')}</button></div>`)
}
function saveMember(){
  const name=$('#m_name').value.trim(),mail=$('#m_mail').value.trim(),n=$('#m_notify').checked
  document.querySelectorAll('.err').forEach(e=>e.textContent='')
  if(!name){$('#e_m_name').textContent=t('eName');return}
  if(mail&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)){$('#e_m_mail').textContent='Email?';return}
  Store.saveMember({...editing,name,relation:$('#m_rel').value.trim(),caregiver_email:mail||null,notify_caregiver:n&&!!mail});closeModal();toast(t('synced'))
}
function delMember(id){if(confirm(t('confirmDel'))){Store.removeMember(id);if(filter===id)filter='all';closeModal()}}
function log(medId,date,time,st){const m=S().medicines.find(x=>x.id===medId);if(!m)return;Store.logDose(m,date,time,st);stopRing()}

/* ---------- name popup, install, settings ---------- */
function nameModal(){
  openModal(`<img class="logo logo-l" src="assets/logo-light.png" alt=""><img class="logo logo-d" src="assets/logo-dark.png" alt=""><div class="center"><h2>${t('welcomeTitle')}</h2><p style="color:var(--mut);margin:0 0 6px">${t('welcomeText')}</p></div>
  ${field('w_name',t('yourName'),'','maxlength="40" autofocus')}<div class="acts"><button class="btn lg" onclick="saveName()">${t('cont')}</button></div>`,true)
  const i=$('#w_name');i&&i.addEventListener('keydown',e=>{if(e.key==='Enter')saveName()})
}
async function saveName(){
  const n=$('#w_name').value.trim()
  if(!n){$('#e_w_name').textContent=t('eName');return}
  Store.setProfile({name:n.slice(0,40)})
  if(!S().members.length)Store.saveMember({name:n.slice(0,40),relation:LANG==='ur'?'خود':'Self'})
  closeModal();render();Store.connect().then(()=>render());setTimeout(maybeInstall,900)
}
function maybeInstall(){if(standalone()||Date.now()-(S().installDismissed||0)<3*864e5||$('#modal').classList.contains('on'))return;installModal()}
function installModal(){
  openModal(`<img class="logo logo-l" src="assets/logo-light.png" alt=""><img class="logo logo-d" src="assets/logo-dark.png" alt=""><div class="center"><h2>${t('installTitle')}</h2><p style="color:var(--mut)">${t('installText')}</p></div>
  ${deferred?'':`<div class="note">${isIOS()?t('iosHelp'):t('deskHelp')}</div>`}
  <div class="acts">${deferred?`<button class="btn lg" onclick="doInstall()">${t('install')}</button>`:''}<button class="btn gh" onclick="dismissInstall()">${deferred?t('later'):t('close')}</button></div>`)
}
function dismissInstall(){S().installDismissed=Date.now();Store.save();closeModal()}
async function doInstall(){if(!deferred)return;deferred.prompt();try{await deferred.userChoice}catch{}deferred=null;closeModal();render()}
function settingsModal(){
  const p=S().profile,st=Store.status(),perm=('Notification' in window)?Notification.permission:'denied'
  const sync=!Store.configured()?t('local'):st==='syncing'?t('syncing'):st==='offline'?t('offline'):t('cloud')
  openModal(`<h2>${t('settings')}</h2>${field('s_name',t('yourName'),p.name,'maxlength="40"')}
  <label>${t('language')}</label><div class="chips"><button class="chip ${LANG==='en'?'on':''}" onclick="setLanguage('en')">English</button><button class="chip ${LANG==='ur'?'on':''}" onclick="setLanguage('ur')">اردو</button></div>
  <label>${t('theme')}</label><div class="chips">${['auto','light','dark'].map(x=>`<button class="chip ${p.theme===x?'on':''}" onclick="setTheme('${x}')">${t(x)}</button>`).join('')}</div>
  <label>${t('notifications')}</label>${perm==='granted'?`<span class="tag ok">${t('notifOn')}</span>`:perm==='denied'?`<span class="tag no">${t('notifBlocked')}</span>`:`<button class="btn" onclick="enableNotif()">${t('enableNotif')}</button>`}
  <label>${t('sync')}</label><div class="banner" style="margin:0"><span class="dot ${Store.configured()&&st==='cloud'?'':'off'}"></span>${sync}</div>
  ${!standalone()?`<div class="acts"><button class="btn gh" onclick="installModal()">⬇ ${t('install')}</button></div>`:''}
  <label>${t('privacy')}</label><div class="note">${t('privacyText')}</div><div class="note">${t('safetyText')}</div>
  <div class="acts"><button class="btn gh" onclick="exportData()">${t('exportData')}</button><button class="btn" onclick="saveSettings()">${t('save')}</button></div>`)
}
function saveSettings(){const n=$('#s_name').value.trim();if(!n){$('#e_s_name').textContent=t('eName');return}Store.setProfile({name:n.slice(0,40)});closeModal();render();toast(t('synced'))}
function setLanguage(l){Store.setProfile({lang:l});setLang(l);render();settingsModal()}
function setTheme(x){Store.setProfile({theme:x});applyTheme();settingsModal()}
function applyTheme(){const th=S().profile.theme;document.documentElement.dataset.theme=th==='auto'?(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'):th}
function exportData(){const d=S(),b=new Blob([JSON.stringify({profile:d.profile,members:d.members,medicines:d.medicines,logs:d.logs},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='dawai-sathi-data.json';document.body.appendChild(a);a.click();a.remove()}
const b64=k=>{const p='='.repeat((4-k.length%4)%4),s=(k+p).replace(/-/g,'+').replace(/_/g,'/'),r=atob(s);return Uint8Array.from([...r].map(c=>c.charCodeAt(0)))}
async function enableNotif(){
  if(!('Notification' in window)){toast('Not supported');return}
  const r=await Notification.requestPermission()
  if(r==='granted')await syncPush(true)
  settingsModal()
}
async function syncPush(create){
  try{
    const K=(window.CONFIG||{}).VAPID_PUBLIC_KEY;if(!K||!Store.configured()||!swReg||!('PushManager' in window))return
    let sub=await swReg.pushManager.getSubscription();if(!sub&&create)sub=await swReg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(K)})
    if(sub){const j=sub.toJSON();await Store.savePush({endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,tz_offset:new Date().getTimezoneOffset()})}
  }catch(e){console.warn('Push setup failed',e)}
}

/* ---------- alarms ---------- */
function unlock(){try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume()}catch{}}
document.addEventListener('click',unlock);document.addEventListener('touchstart',unlock)
function beep(){if(!ctx)return;try{[0,.25,.5].forEach(x=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=880;o.connect(g);g.connect(ctx.destination);const s=ctx.currentTime+x;g.gain.setValueAtTime(.2,s);g.gain.exponentialRampToValueAtTime(.001,s+.2);o.start(s);o.stop(s+.22)})}catch{}}
function startRing(){stopRing();beep();ringT=setInterval(()=>{beep();try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch{}},2500);let f=0;titleT=setInterval(()=>{document.title=(f++%2)?t('app'):'🔔 '+t('app')},900)}
function stopRing(){clearInterval(ringT);clearInterval(titleT);document.title=t('app')}
function tick(){
  updCd()
  if(alarm||!S().profile.name)return
  const d=dosesFor(dstr(new Date()),'all').find(x=>x.st==='due'&&!(snooze[x.m.id+x.time]>Date.now()))
  if(!d)return
  snooze[d.m.id+d.time]=Date.now()+15*60000
  alarm=d;const multi=S().members.length>1
  openModal(`<div class="center"><div class="bell">🔔</div><h2>${t('alarmTitle',{m:esc(d.m.name)})}</h2><p style="color:var(--mut)">${multi?esc(mname(d.m.member_id))+' · ':''}${f12(d.time)}<br>${esc(d.m.instructions||'')}</p><b>${t('didTake')}</b></div>
  <div class="acts"><button class="btn" onclick="ansAlarm('taken')">${t('yes')}</button><button class="btn gh" onclick="ansAlarm('skipped')">${t('no')}</button></div><div class="acts"><button class="btn gh" onclick="ansAlarm('snooze')">${t('snooze')}</button></div>`,true)
  startRing()
  if(window.Notification&&Notification.permission==='granted'&&document.hidden&&swReg)swReg.showNotification(t('alarmTitle',{m:d.m.name}),{body:d.m.instructions||'',icon:'assets/icon-192.png',tag:d.m.id+d.time,requireInteraction:true})
}
function ansAlarm(a){const d=alarm;alarm=null;stopRing();closeModal();if(a==='snooze'){snooze[d.m.id+d.time]=Date.now()+10*60000;return}Store.logDose(d.m,d.date,d.time,a)}
function updCd(){
  const e=$('#cd');if(!e)return
  const n=dosesFor(dstr(new Date()),filter).find(x=>x.st==='upcoming'||x.st==='due');if(!n)return
  const now=new Date(),diff=mins(n.time)-(now.getHours()*60+now.getMinutes())
  e.textContent=diff>0?f12(n.time)+' · '+t('inT',{h:Math.floor(diff/60),m:diff%60}):f12(n.time)+' · '+t('due')
}

/* ---------- shell ---------- */
function go(v){view=v;render();scrollTo(0,0)}
function render(){
  setLang(S().profile.lang);applyTheme()
  const st=Store.status(),tabs=[['home','🏠',t('home')],['meds','💊',t('meds')],['stock','📦',t('stock')],['reports','📊',t('reports')],['family','👨‍👩‍👧',t('family')]]
  const showInstall=!standalone()&&(deferred||true)
  const banner=!Store.configured()?`<div class="banner"><span class="dot off"></span>${t('local')}</div>`:st==='offline'?`<div class="banner"><span class="dot off"></span>${t('offline')}</div>`:st==='syncing'?`<div class="banner"><span class="dot pulse"></span>${t('syncing')}</div>`:''
  $('#app').innerHTML=`<header><div class="brand"><img class="logo-l" src="assets/logo-light.png" alt=""><img class="logo-d" src="assets/logo-dark.png" alt=""><span>${t('app')}</span></div><div class="sp"></div>
  <button class="ib" onclick="setLanguage(LANG==='en'?'ur':'en')">${LANG==='en'?'اردو':'EN'}</button>
  ${showInstall?`<button class="ib" onclick="installModal()" aria-label="${t('install')}">⬇</button>`:''}
  <button class="ib" onclick="settingsModal()" aria-label="${t('settings')}">⚙️</button></header>${banner}
  <main>${{home:vHome,meds:vMeds,stock:vStock,reports:vReports,family:vFamily}[view]()}</main>`
  $('#nav').innerHTML=tabs.map(x=>`<button class="${view===x[0]?'on':''}" onclick="go('${x[0]}')"><span>${x[1]}</span>${x[2]}</button>`).join('')
  document.title=t('app')
}
function handleAction(act,med,time,date){
  const m=S().medicines.find(x=>x.id===med);if(m&&(act==='taken'||act==='skipped')){Store.logDose(m,date||dstr(new Date()),time,act);toast(t('synced'))}
}
async function boot(){
  setLang(S().profile.lang);render()
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;render()})
  window.addEventListener('appinstalled',()=>{deferred=null;closeModal();render()})
  Store.subscribe(()=>render())
  if('serviceWorker' in navigator){
    try{swReg=await navigator.serviceWorker.register('sw.js')}catch(e){console.warn('SW failed',e)}
    navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.type==='dose-action')handleAction(e.data.action,e.data.med,e.data.time,e.data.date)})
  }
  await Store.init();render()
  const q=new URLSearchParams(location.search);if(q.get('act')){handleAction(q.get('act'),q.get('med'),q.get('time'),q.get('date'));history.replaceState(null,'',location.pathname)}
  if(!S().profile.name)nameModal();else{Store.connect().then(()=>{render();syncPush(false)});setTimeout(maybeInstall,2500)}
  tick();setInterval(tick,10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()})
  setInterval(()=>{if(view==='home'&&!$('#modal').classList.contains('on'))render()},60000)
}
boot()
