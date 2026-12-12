// Data layer: local cache (works offline) + Supabase sync (cloud backend, anonymous account).
const Store=(()=>{
  const LS='dawai-sathi-v3',C=window.CONFIG||{}
  const def=()=>({profile:{name:'',lang:'en',theme:'auto'},members:[],medicines:[],logs:[],outbox:[],installDismissed:0})
  let S;try{S=JSON.parse(localStorage.getItem(LS))}catch{}
  S=Object.assign(def(),S||{})
  let sb=null,user=null,state='local',flushing=false
  const subs=[]
  const uid=()=>crypto.randomUUID?crypto.randomUUID():'id'+Date.now()+Math.random().toString(16).slice(2)
  const save=()=>{try{localStorage.setItem(LS,JSON.stringify(S))}catch{}}
  const emit=()=>subs.forEach(f=>f())
  const TABLES={members:'members',medicines:'medicines',logs:'dose_logs'}
  const CONFLICT={logs:'medicine_id,scheduled_for,time'}

  async function init(){
    if(C.SUPABASE_URL&&C.SUPABASE_ANON_KEY&&window.supabase){
      sb=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_ANON_KEY)
      try{const {data}=await sb.auth.getSession();user=data.session?data.session.user:null}catch{}
      state=user?'cloud':'local'
      if(user)await pull()
    }
    window.addEventListener('online',()=>{flush().then(pull)})
    window.addEventListener('focus',()=>{if(user)flush().then(pull)})
  }
  async function connect(){ // called after the user enters a name
    if(!sb)return false
    if(!user){try{const {data,error}=await sb.auth.signInAnonymously();if(error)throw error;user=data.user}catch(e){console.warn('Auth failed',e);state='local';emit();return false}}
    state='cloud'
    await sb.from('profiles').upsert({id:user.id,name:S.profile.name,lang:S.profile.lang})
    await flush();await pull();return true
  }
  async function pull(){
    if(!sb||!user||S.outbox.length)return
    try{
      const [m,d,l,p]=await Promise.all([sb.from('members').select('*'),sb.from('medicines').select('*'),sb.from('dose_logs').select('*'),sb.from('profiles').select('*').eq('id',user.id).maybeSingle()])
      if(m.error||d.error||l.error)throw (m.error||d.error||l.error)
      S.members=m.data;S.medicines=d.data;S.logs=l.data
      if(p.data&&p.data.name){S.profile.name=p.data.name}
      save();state='cloud';emit()
    }catch(e){console.warn('Pull failed',e);state='offline';emit()}
  }
  async function flush(){
    if(!sb||!user||flushing||!S.outbox.length)return
    flushing=true;state='syncing';emit()
    try{
      while(S.outbox.length){
        const op=S.outbox[0];let r
        if(op.k==='up'){r=await sb.from(op.table).upsert({...op.row,user_id:user.id},op.conflict?{onConflict:op.conflict}:undefined)}
        else r=await sb.from(op.table).delete().eq('id',op.id)
        if(r.error)throw r.error
        S.outbox.shift();save()
      }
      state='cloud'
    }catch(e){console.warn('Sync error',e);state=navigator.onLine?'offline':'offline'}
    flushing=false;emit()
  }
  function queue(op){if(!sb)return;S.outbox.push(op);save();flush()}
  function upsert(key,row){
    const a=S[key],i=a.findIndex(x=>x.id===row.id);i<0?a.push(row):a[i]=row
    save();emit();queue({k:'up',table:TABLES[key],row,conflict:CONFLICT[key]})
  }
  function remove(key,id){S[key]=S[key].filter(x=>x.id!==id);save();emit();queue({k:'del',table:TABLES[key],id})}

  return{
    async savePush(row){if(!sb||!user)return false;const {error}=await sb.from('push_subscriptions').upsert({...row,user_id:user.id},{onConflict:'endpoint'});return !error},
    init,connect,subscribe:f=>subs.push(f),get:()=>S,status:()=>state,configured:()=>!!sb,uid,save,emit,
    setProfile(p){Object.assign(S.profile,p);save();emit();if(sb&&user)sb.from('profiles').upsert({id:user.id,name:S.profile.name,lang:S.profile.lang}).then(()=>{})},
    saveMember(m){if(!m.id)m.id=uid();upsert('members',m);return m},
    removeMember(id){S.medicines=S.medicines.filter(x=>x.member_id!==id);S.logs=S.logs.filter(x=>x.member_id!==id);remove('members',id)},
    saveMedicine(m){if(!m.id)m.id=uid();upsert('medicines',m);return m},
    removeMedicine(id){S.logs=S.logs.filter(x=>x.medicine_id!==id);remove('medicines',id)},
    logDose(med,date,time,status){
      const ex=S.logs.find(l=>l.medicine_id===med.id&&l.scheduled_for===date&&l.time===time)
      if(ex&&ex.status==='taken'&&status==='taken')return
      if(status==='taken'&&(!ex||ex.status!=='taken')&&med.stock>0){med.stock--;upsert('medicines',med)}
      upsert('logs',{id:ex?ex.id:uid(),medicine_id:med.id,member_id:med.member_id,scheduled_for:date,time,status,logged_at:new Date().toISOString()})
    }
  }
})()
