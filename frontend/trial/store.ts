import {prepare} from './mail'
import {ref} from 'vue'
import type {Task, Temporal} from '../src/types'
import type {Opportunity} from '../src/workspace'
import {active} from '../src/workspace'
import {occursOn,shiftDate} from '../src/calendar'

export const zone='Asia/Shanghai'
export const invite={
 company:'小红书', subject:'小红书校园招聘在线考试', platform:'赛码',
 day:'2026-12-16', start:'19:00', end:'21:00',
 rules:[
  '投递多个职位可能收到多封邀请，请分别核对。',
  '同一邀请中，本周场次任选一场，无需全部参加。',
  '本周未作答将顺延至下周，是否再发邀请取决于岗位招聘情况。',
  '一旦开始作答就无法暂停，退出系统后仍会计时。'
 ]
}
export const choices={pending:'待核对',attended:'已参加',missed:'未参加'}
export type Outcome=keyof typeof choices
interface Item {id:string;text:string;completed:boolean;version:number}
interface RecordTask extends Task {
 application_id:string|null; items:Item[]; updated_at:string
}
interface Company extends Opportunity {source:string;history:object[]}
interface Store {sequence:number;applications:Company[];tasks:RecordTask[];outcome:Outcome}
const key='offerpilot:web:1'
const timestamp=()=>new Date().toISOString()
function empty():Store {
 return {sequence:0,applications:[],
   tasks:[],outcome:'pending'}
}
export const volatile=ref(false)
function restore():Store {
 try {
  const value=JSON.parse(sessionStorage.getItem(key)||'null')
  if(value && Array.isArray(value.tasks)&&Array.isArray(value.applications)
    &&Object.hasOwn(choices,value.outcome))return value
 }catch{volatile.value=true}
 return empty()
}
let data=restore()
export function snapshot(){return structuredClone(data)}
function persist(){
 try{sessionStorage.setItem(key,JSON.stringify(data));volatile.value=false}
 catch{volatile.value=true}
}
export function openDemo(){
 if(!data.applications.some(a=>a.id==='campus')){
  data.applications.unshift({id:'campus',company:invite.company,position:null,
   stage:'written_exam',source:'mail',updated_at:timestamp(),history:[],version:1})
  persist()
 }
}
export function reset(){data=empty();persist()}
export function record(value:Outcome){data.outcome=value;persist()}
export class ApiError extends Error {status=409;code='VERSION_CONFLICT'}
export const errorText=(e:unknown)=>e instanceof Error?e.message:'请刷新后重试。'
const uid=()=>'web-'+(++data.sequence)
function check(row:{version:number},expected:number){
 if(row.version!==expected)throw new ApiError('记录已更新，请重新打开。')
}
function change(a:Company,action:string,fields:object={}){
 a.version++
 a.updated_at=timestamp()
 a.history.push({id:uid(),at:a.updated_at,action:'application.'+action,actor:'user',...fields})
}
function company(id:string){
 const a=data.applications.find(a=>a.id===id)
 if(!a)throw new Error('请重新选择申请。')
 return a
}
function task(id:string){
 const t=data.tasks.find(t=>t.id===id)
 if(!t)throw new Error('事件不存在。')
 return t
}
function editTime(t:RecordTask,time:Temporal){
 t.temporal=time
 t.starts_at=time.starts_at||null
 t.ends_at=time.ends_at||null
 t.due_at=time.due_at||null
 t.due_date=time.local_date||null
 t.confirmed=!time.needs_confirmation
}
function touch(t:RecordTask){t.version++;t.updated_at=timestamp()}
function forView(t:RecordTask){
 return {...t,location:t.event_details?.location||'',preparation_total:t.items.length,
  preparation_done:t.items.filter(i=>i.completed).length}
}
function calendar(start:string){
 const days=Array.from({length:7},(_,i)=>shiftDate(start,i))
 const open=data.tasks.filter(active)
 const entries=open.filter(t=>days.some(d=>occursOn(t,d,zone)))
 const uncertain_entries=open.filter(t=>!t.confirmed&&(!t.due_date||days.includes(t.due_date)))
 const conflicts=[]
 const slots=entries.filter(t=>t.starts_at).sort((a,b)=>Date.parse(a.starts_at!)-Date.parse(b.starts_at!))
 for(const [i,t] of slots.entries()){
  for(let j=i+1;j<slots.length && conflicts.length<=500;j++){
   const next=slots[j]!
   if(t.ends_at?Date.parse(t.ends_at)<=Date.parse(next.starts_at!):next.starts_at!==t.starts_at)break
   conflicts.push({kind:t.ends_at&&next.ends_at?'overlap':'possible',task_ids:[t.id,next.id]})
  }
 }
 return {entries,uncertain_entries,conflicts:conflicts.slice(0,500),conflicts_truncated:conflicts.length>500}
}
function route(path:string,method:string,b:any){
 const [raw,query]=path.split('?')
 const [,group,id,op,itemId]=raw!.split('/')
 if(group==='settings')return {timezone:zone}
 if(group==='workspace')return {applications:data.applications,tasks:data.tasks.map(forView),
  timezone:zone,as_of:timestamp(),review_count:Number(data.applications[0]?.id==='campus'&&data.outcome==='pending')}
 if(group==='calendar')return calendar(new URLSearchParams(query).get('start')!)
 if(group==='applications'){
  if(!id){
   if(method==='GET')return data.applications.map(a=>({...a,tasks:data.tasks.filter(t=>t.application_id===a.id)}))
   const a:Company={...b,id:uid(),version:0,history:[],source:'manual'}
   change(a,'created',{new_stage:a.stage})
   data.applications.push(a)
   return a
  }
  const a=company(id)
  check(a,b.expected_version)
  if(method==='PATCH'){
   const old_stage=a.stage
   Object.assign(a,b.changes)
   change(a,old_stage===a.stage?'changed':'stage_changed',{old_stage,new_stage:a.stage})
  }else{
   const t=task(b.task_id),old=t.application_id
   check(t,b.expected_task_version)
   const dest=op==='link'?id:null
   if(old){
    const source=company(old)
    check(source,dest?b.expected_source_version:b.expected_version)
    change(source,'task_unlinked',{task_id:t.id,new_application_id:dest})
   }
   if(dest)change(a,'task_linked',{task_id:t.id,old_application_id:old})
   t.application_id=dest
   touch(t)
  }
  return a
 }
 if(group!=='tasks')throw new Error('此功能仅在桌面版提供。')
 if(!id&&method==='GET')return data.tasks
 const patch=id?b.changes:b
 const url=patch?.event_details?.meeting_url
 if(url&&!/^https?:\/\//i.test(url))throw new Error('会议链接须使用 HTTP 或 HTTPS。')
 if(!id){
  const t:RecordTask={...b,id:uid(),items:[],version:1,updated_at:timestamp(),status:'pending',application_id:b.application_id||null}
  editTime(t,b.temporal)
  if(b.application_id){
   const a=company(b.application_id)
   check(a,b.expected_application_version)
   change(a,'task_linked',{task_id:t.id})
  }
  data.tasks.push(t)
  return t
 }
 const t=task(id)
 if(op==='preparations'){
  if(method!=='GET'){
   check(t,b.expected_parent_version)
   if(method==='POST'){
    const texts=itemId==='templates'?['核对时间与参加方式','检查网络与设备','整理所需材料']:[b.text]
    for(const text of texts)if(!t.items.some(i=>i.text===text))t.items.push({id:uid(),text,completed:false,version:1})
   }else{
    const item=t.items.find(i=>i.id===itemId)!
    check(item,b.expected_version)
    if(method==='DELETE')t.items=t.items.filter(i=>i!==item)
    else{Object.assign(item,b.changes);item.version++}
   }
   touch(t)
  }
  return {items:t.items,parent_version:t.version,parent_notice:null}
 }
 if(method!=='GET'){
  check(t,b.expected_version)
  if(method==='PATCH'){
   Object.assign(t,patch)
   if(patch.temporal)editTime(t,patch.temporal)
  }else t.status=op==='complete'?'done':op==='cancel'?'cancelled':'pending'
  touch(t)
 }
 return t
}
// Keep the desktop component contract, but never issue network requests.
export async function request<T=any>(path:string,method='GET',body:unknown={}):Promise<T>{
 const result=route(path,method,body)
 if(method!=='GET')persist()
 return structuredClone(result) as T
}
export async function requestPage<T>(path:string){return {data:await request<T[]>(path),next_cursor:null}}

// The entire review is committed once. Neither source text nor model quotes are stored.
export function confirmMail(draft:import('./mail').Recognition){
 const {company:name,position,tasks,day}=prepare(draft)
 const previous=snapshot()
 try{
  const stage=tasks.find(t=>['interview','written_exam','assessment','offer'].includes(t.kind))?.kind||'applied'
  let app=data.applications.find(a=>a.id!=='campus'&&a.company===name&&a.position===position&&a.stage!=='closed')
  if(!app){
   app={company:name,position,id:uid(),version:0,history:[],source:'mail',stage,updated_at:timestamp()}
   change(app,'created',{new_stage:stage})
   data.applications.push(app)
  }
  for(const t of tasks){
   const stamp=t.temporal.starts_at||t.temporal.due_at
   if(data.tasks.some(item=>item.application_id===app.id&&item.kind===t.kind&&item.status!=='cancelled'
      &&(item.starts_at||item.due_at)===stamp))throw new Error('该申请已有同类型、同时间的事项。请取消勾选重复项后再保存。')
   route('/tasks','POST',{...t,application_id:app.id,expected_application_version:app.version})
  }
  persist()
  return {day,count:tasks.length,company:name}
 }catch(e){data=previous;throw e}
}
