import PostalMime from 'postal-mime'
import {dayKey} from '../src/calendar'
import {kindNames,temporalFromForm} from '../src/domain'

export interface Candidate {
 kind:string;date:string;start:string;end:string;quote:string;location:string;optional:boolean;selected:boolean
}
export interface Recognition {company:string;position:string;events:Candidate[]}

export function clean(input:string){
 return input.replace(/&#(x[\da-f]+|\d+);/gi,(_,s:string)=>{
  const n=Number(s.toLowerCase().replace(/^x/,'0x'))
  return n>0&&n<=0x10ffff?String.fromCodePoint(n):''
 }).replace(/&nbsp;|\u00a0/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
 .replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\r\n?/g,'\n').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim()
}
export function mask(input:string){
 return clean(input)
  .replace(/(?:https?:\/\/|www\.)[^\s<>"，。；、）)]+/gi,'[链接]')
  .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[邮箱]')
  .replace(/(?:\+?86[ -]?)?1[3-9]\d[ -]?\d{4}[ -]?\d{4}\b/g,'[手机]')
  .replace(/\b\d{17}[0-9xX]\b/g,'[证件号]')
  .replace(/(验证码|密码|会议号|准考证号|考号|口令)[：:\s]*[\w-]+/g,'$1 [已隐藏]')
  .replace(/(?:尊敬的|亲爱的)\s*[^，,：:\n]{1,10}?(?:先生|女士|同学)/g,'同学')
}
export async function readMail(file:File){
 if(!/\.(txt|eml)$/i.test(file.name))throw new Error('请选择 .eml 邮件或 .txt 文本。')
 if(!file.size||file.size>2*1024*1024)throw new Error('文件为空或超过 2 MB，请改为粘贴正文。')
 const bytes=await file.arrayBuffer()
 let text=''
 if(/\.eml$/i.test(file.name)){
  try{
   const mail=await PostalMime.parse(bytes,{forceRfc822Attachments:true,maxNestingDepth:24,maxHeadersSize:131072,maxPartCount:200})
   const plain=mail.text?.trim()||mail.html?.replace(/<(style|script|head)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<(?:br|\/p|\/div|\/li|\/tr)\b[^>]*>/gi,'\n').replace(/<[^>]{1,4096}>/g,' ').trim()
   if(!plain)throw new Error()
   text=[mail.subject,plain].filter(Boolean).join('\n')
  }catch{throw new Error('无法读取邮件正文，请导出标准 EML 或粘贴文字。')}
 }else{
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{text=new TextDecoder('gb18030').decode(bytes)}
 }
 if(!text.trim()||text.includes('\0'))throw new Error('未读取到文字正文，请改用粘贴。')
 return mask(text)
}

export async function recognize(mail:string,signal:AbortSignal){
 const response=await fetch('/portfolio/offerpilot/api/extract',{
  method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal,
  headers:{'Content-Type':'application/json','X-OfferPilot':'1'},body:JSON.stringify({mail})
 })
 const payload=await response.json().catch(()=>null)
 if(!response.ok||!payload?.result?.events?.length)throw new Error(payload?.detail||'识别服务暂时不可用，请稍后重试。')
 return selectDefaults(payload.result)
}
export function selectDefaults(result:Recognition){
 for(const e of result.events)e.selected=!!(e.date&&e.start&&!e.optional&&!past(e))
 return result
}
export function past(e:Candidate){
 return !!e.date&&Date.parse(e.date+'T'+(e.end||e.start||'23:59')+':00+08:00')<Date.now()
}
export function prepare(draft:Recognition){
 const company=draft.company.trim(),position=draft.position.trim()||null
 if(!company)throw new Error('请先补充公司名称。')
 const selected=draft.events.filter(e=>e.selected)
 if(!selected.length)throw new Error('请勾选要保存的事项。')
 const groups=new Set<string>()
 const tasks=selected.map(e=>{
  if(e.optional&&groups.has(e.kind))throw new Error('同一类可选场次请只勾选一场。')
  if(e.optional)groups.add(e.kind)
  if(!Object.hasOwn(kindNames,e.kind))throw new Error('请核对事项类型。')
  if(!e.date||!e.start||!/^\d{4}-\d\d-\d\d$/.test(e.date))throw new Error('请补齐所选事项的日期和时间，或取消勾选。')
  const zone='Asia/Shanghai',scheduled=['interview','written_exam','assessment'].includes(e.kind)
  const temporal=temporalFromForm(e.date,e.start,scheduled?'interview':e.kind,zone)
  if(scheduled&&e.end){
   if(e.end<=e.start)throw new Error('结束时间须晚于开始时间，跨日请先留空结束时间，再到待办里完善。')
   temporal.ends_at=temporalFromForm(e.date,e.end,'interview',zone).starts_at
  }
  const title=[company,position,kindNames[e.kind]].filter(Boolean).join(' · ').slice(0,200)
  return {title,kind:e.kind,priority:2,temporal,event_details:{location:e.location.trim(),meeting_url:''},
   source:{subject:'SenseNova 识别 · 已核对'}}
 })
 const day=dayKey(tasks.map(t=>t.temporal.starts_at||t.temporal.due_at!).sort()[0]!, 'Asia/Shanghai')
 return {company,position,tasks,day}
}
