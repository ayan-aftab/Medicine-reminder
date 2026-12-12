// Runs every minute (see README). Sends background push reminders and optional caregiver emails.
import {createClient} from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const sb=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')||'mailto:you@example.com',Deno.env.get('VAPID_PUBLIC_KEY')!,Deno.env.get('VAPID_PRIVATE_KEY')!)

// tzOffset follows JS getTimezoneOffset(): minutes behind UTC
const local=(offset:number,minus=0)=>new Date(Date.now()-offset*60000-minus*60000).toISOString()

Deno.serve(async()=>{
  const {data:subs}=await sb.from('push_subscriptions').select('*')
  const {data:meds}=await sb.from('medicines').select('*, members(name,caregiver_email,notify_caregiver)').eq('active',true)
  let sent=0
  for(const s of subs||[]){
    const iso=local(s.tz_offset||0),date=iso.slice(0,10),hm=iso.slice(11,16)
    for(const m of (meds||[]).filter((x:any)=>x.user_id===s.user_id)){
      if((m.start_date&&date<m.start_date)||(m.end_date&&date>m.end_date)||!m.times.includes(hm))continue
      const {data:log}=await sb.from('dose_logs').select('id').eq('medicine_id',m.id).eq('scheduled_for',date).eq('time',hm).maybeSingle()
      if(log)continue
      const payload=JSON.stringify({title:'Time for '+m.name,body:(m.members?.name||'')+' · '+(m.instructions||'Take as prescribed'),med:m.id,time:hm,date})
      try{await webpush.sendNotification({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},payload);sent++}
      catch(e){if([404,410].includes((e as any).statusCode))await sb.from('push_subscriptions').delete().eq('id',s.id)}
    }
    // Optional caregiver email, only when the dose is still unlogged 60 minutes later
    const key=Deno.env.get('RESEND_API_KEY');if(!key)continue
    const iso2=local(s.tz_offset||0,60),d2=iso2.slice(0,10),h2=iso2.slice(11,16)
    for(const m of (meds||[]).filter((x:any)=>x.user_id===s.user_id&&x.members?.notify_caregiver&&x.members?.caregiver_email&&x.times.includes(h2))){
      const {data:log}=await sb.from('dose_logs').select('id').eq('medicine_id',m.id).eq('scheduled_for',d2).eq('time',h2).maybeSingle()
      if(log)continue
      await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
        body:JSON.stringify({from:Deno.env.get('MAIL_FROM')||'Dawai Sathi <onboarding@resend.dev>',to:[m.members.caregiver_email],subject:'Missed dose reminder',
        text:`${m.members.name} has not marked ${m.name} (${h2}) as taken. Please check in with them.`})}).catch(()=>{})
    }
  }
  return new Response(JSON.stringify({sent}),{headers:{'Content-Type':'application/json'}})
})
