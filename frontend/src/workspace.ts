import {dayKey, shiftDate} from './calendar'
import type { Task } from './types'

export interface Opportunity {
  id:string; company:string; position:string|null; stage:string; version:number; updated_at:string
}
export type Brief = Pick<Task,'id'|'title'|'kind'|'status'|'priority'|'version'|'due_at'|'starts_at'|'ends_at'|'due_date'|'confirmed'|'next_reminder_at'> & {
  application_id:string|null; location:string; preparation_done:number; preparation_total:number; updated_at:string
}
export interface Snapshot {applications:Opportunity[];tasks:Brief[];as_of:string;timezone:string;review_count:number}
export const stageNames: Record<string,string> = {applied:'已投递', assessment:'测评', written_exam:'笔试', interview:'面试', awaiting_result:'等结果', offer:'录用通知', closed:'已关闭'}
export const labels = {live:'正在进行',today:'今天',overdue:'已过截止时间',check:'核对结果',upcoming:'接下来',undated:'时间待定',done:'已完成',cancelled:'已取消'}
export type Bucket = keyof typeof labels
export const active = (t:{status:string}) => !['done','cancelled'].includes(t.status)
export function dayOf(t:Brief,zone:string){
  const stamp=t.starts_at||t.due_at
  return stamp?dayKey(stamp,zone):t.due_date||''
}
export function bucket(t:Brief,now:Date,zone:string):Bucket {
  if(!active(t)) return t.status==='done'?'done':'cancelled'
  const day=dayOf(t,zone),today=dayKey(now,zone)
  if(!day)return 'undated'
  if(t.starts_at && Date.parse(t.starts_at)<=now.getTime())
    return t.ends_at && Date.parse(t.ends_at)>now.getTime()?'live':'check'
  if(t.due_at?Date.parse(t.due_at)<now.getTime():day<today)return 'overdue'
  return day===today?'today':'upcoming'
}
export function collisions(tasks:Brief[],now:Date){
  // Keep only one actionable counterpart per event. Avoid materializing every pair.
  const slots=tasks.filter(t=>active(t)&&t.confirmed&&t.starts_at&&Date.parse(t.ends_at||t.starts_at)>=+now)
    .sort((a,b)=>Date.parse(a.starts_at!)-Date.parse(b.starts_at!))
  const matches=new Map<string,{title:string;possible:boolean}>()
  let longest:Brief|undefined, previous:Brief|undefined
  for(const current of slots){
    const other=longest && Date.parse(longest.ends_at!)>Date.parse(current.starts_at!) ? longest :
      previous && Date.parse(previous.starts_at!)===Date.parse(current.starts_at!)?previous:undefined
    if(other){
      const possible=!other.ends_at||!current.ends_at
      for(const [a,b] of [[current,other],[other,current]]){
        if(!matches.has(a.id)||!possible)matches.set(a.id,{title:b.title,possible})
      }
    }
    if(current.ends_at&&(!longest||Date.parse(current.ends_at)>Date.parse(longest.ends_at!)))longest=current
    previous=current
  }
  return matches
}
export function plan(data:Snapshot,now:Date){
  const zone=data.timezone, today=dayKey(now,zone)
  const firms=new Map(data.applications.map(a=>[a.id,a]))
  const overlaps=collisions(data.tasks,now)
  const scheduled=new Set(data.tasks.filter(active).map(t=>t.application_id))
  const follow=data.applications.filter(a=>a.stage!=='closed'&&!scheduled.has(a.id))
  const rows=data.tasks.map(t=>{
    const app=firms.get(t.application_id||''), group=bucket(t,now,zone)
    const day=group==='live'?today:dayOf(t,zone)
    return {task:t,app,group,day,overlap:overlaps.get(t.id),
      text:[t.title,t.location,app?.company,app?.position].join(' ').toLowerCase(),
      stamp:Date.parse(t.starts_at||t.due_at||'')||Number.MAX_SAFE_INTEGER}
  }).sort((a,b)=>{
    if(!active(a.task)&&!active(b.task))return Date.parse(b.task.updated_at)-Date.parse(a.task.updated_at)
    if(active(a.task)!==active(b.task))return active(a.task)?-1:1
    return (a.day||'z').localeCompare(b.day||'z') || a.stamp-b.stamp || a.task.priority-b.task.priority
  })
  const days=Array.from({length:7},(_,i)=>{
    const date=shiftDate(today,i)
    return {date,count:rows.filter(r=>active(r.task)&&r.day===date).length}
  })
  return {rows,days,follow,overlaps,today}
}
export function followDraft(app:Opportunity,today:string){
  const action:Record<string,string>={interview:'准备面试',assessment:'完成测评',written_exam:'准备笔试',offer:'核对录用条件',awaiting_result:'跟进面试结果',applied:'跟进投递进度'}
  if(import.meta.env.MODE==='trial'&&app.id==='campus')action.written_exam='跟进笔试安排'
 return {title:[action[app.stage]||'跟进申请',app.company,app.position].filter(Boolean).join(' · ').slice(0,200),
    kind:app.stage==='offer'?'offer':'custom',date:shiftDate(today,1),time:'10:00',application_id:app.id}
}

export const purposes={progress:'询问进度',arrange:'确认安排',thanks:'面试致谢',offer:'核对录用细节'}
export function letter(app:Pick<Opportunity,'company'|'position'>,purpose:keyof typeof purposes){
 const position=app.position?.trim()
 const role=position?'「'+position+'」岗位':'所申请的岗位'
 const body={
   progress:'想请教目前的招聘进度，以及预计何时有下一步消息。如果还需要我补充材料，请随时告诉我。',
   arrange:'想核对下一轮的日期、时间、参加方式和需要准备的材料，方便我提前安排。',
   thanks:'感谢您和团队抽时间与我交流。我对这个机会依然很感兴趣。如需进一步说明项目经历，我很乐意补充。',
   offer:'想进一步确认预计入职日期、回复期限和签约所需材料，方便我妥善安排后续事项。'
 }
 return app.company.trim()+'招聘团队，您好！\n\n关于'+role+'，'+body[purpose]+'\n\n感谢您的时间，祝工作顺利！'
}
