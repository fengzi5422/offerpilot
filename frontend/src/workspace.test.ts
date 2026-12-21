import {describe,expect,it} from 'vitest'
import {bucket,collisions,followDraft,plan,type Brief,type Opportunity} from './workspace'
const now=new Date('2030-12-31T16:10:00Z')
const zone='Asia/Shanghai'
const base:Brief={id:'a',title:'电话面试',application_id:null,kind:'interview',status:'pending',
  confirmed:true,priority:1,version:1,updated_at:now.toISOString(),location:'线上',preparation_done:0,preparation_total:0}
const firm:Opportunity={id:'f',company:'云帆',position:'研发',stage:'interview',version:1,updated_at:now.toISOString()}
const task=(id:string,starts_at?:string,ends_at?:string)=>({...base,id,starts_at,ends_at})
describe('任务边界',()=>{
 it('在跨年午夜沿用设置时区',()=>{
   expect(bucket({...base,due_date:'2031-01-01'},now,zone)).toBe('today')
   expect(bucket({...base,due_date:'2031-01-01'},now,'UTC')).toBe('upcoming')
   expect(bucket({...base,due_date:'2030-12-31'},now,zone)).toBe('overdue')
 })
 it('跨日面试只在明确结束后进入核对',()=>{
   const call=task('1','2030-12-31T15:50Z','2030-12-31T16:30Z')
   expect(bucket(call,now,zone)).toBe('live')
   expect(bucket(call,new Date(call.ends_at!),zone)).toBe('check')
   expect(bucket({...call,ends_at:null},now,zone)).toBe('check')
 })
 it('取消和完成均单独归档',()=>{
   for(const status of ['cancelled','done'])expect(bucket({...base,status},now,zone)).toBe(status)
 })
 it('日期未知与日期待定不虚构提醒',()=>{
   expect(bucket(base,now,zone)).toBe('undated')
   expect(bucket({...base,due_at:'2030-12-31T16:09Z'},now,zone)).toBe('overdue')
 })
})
describe('冲突核对',()=>{
 const first=task('1','2031-01-01T01:00Z','2031-01-01T03:00Z')
 const inside=task('2','2031-01-01T01:30Z','2031-01-01T02:00Z')
 it('只标记真实重合，首尾相接不冲突',()=>{
   const other=task('3','2031-01-01T03:00Z','2031-01-01T04:00Z')
   expect(collisions([first,inside,other],now).size).toBe(2)
   expect(collisions([first,other],now).size).toBe(0)
 })
 it('保留包含多个短事件的长区间',()=>{
   const third=task('3','2031-01-01T02:15Z','2031-01-01T02:40Z')
   expect(collisions([third,first,inside],now).size).toBe(3)
 })
 it('缺结束时刻只标记可能冲突',()=>{
   expect(collisions([first,{...inside,ends_at:null}],now).get('2')?.possible).toBe(true)
 })
 it('忽略已取消、过去和待确认',()=>{
   expect(collisions([first,{...inside,status:'cancelled'},{...inside,confirmed:false}],now).size).toBe(0)
   expect(collisions([first,inside],new Date('2032-01-01')).size).toBe(0)
 })
})
it('跨 200 条后继续计数，无下一步只列未关闭的岗位',()=>{
 const current={...base,application_id:'f',due_date:'2031-01-01'}
 const rows=Array.from({length:209},(_,i)=>({...base,id:String(i),status:'done'}))
 const result=plan({tasks:[...rows,current],applications:[firm,{...firm,id:'g'},{...firm,id:'h',stage:'closed'}],
   timezone:zone,as_of:now.toISOString(),review_count:3},now)
 expect(result.days[0].count).toBe(1)
 expect(result.rows[0].text).toContain('云帆 研发')
 expect(result.follow.map(f=>f.id)).toEqual(['g'])
})
it('跟进默认次日本地时间，可编辑且不改阶段',()=>{
 expect(followDraft(firm,'2030-12-31')).toMatchObject({title:'准备面试 · 云帆 · 研发',date:'2031-01-01',time:'10:00',application_id:'f'})
 expect(firm.stage).toBe('interview')
})

import {reminderInput,reminderInstant} from './domain'
it('准备提醒录入与回显使用同一个时区',()=>{
 const stamp=reminderInstant('2032-04-08T17:10','Asia/Tokyo',+now)
 expect(stamp).toBe('2032-04-08T08:10:00.000Z')
 expect(reminderInput(stamp,'Asia/Tokyo')).toBe('2032-04-08T17:10')
 expect(reminderInput(stamp,'Asia/Shanghai')).toBe('2032-04-08T16:10')
 expect(reminderInstant('',zone,+now)).toBeNull()
})
it('不猜测不存在和重复的本地时刻，也不创建过期提醒',()=>{
 expect(()=>reminderInstant('2030-03-10T02:30','America/New_York',0)).toThrow('不存在')
 expect(()=>reminderInstant('2030-11-03T01:30','America/New_York',0)).toThrow('重叠')
 expect(()=>reminderInstant('2030-01-01T00:00',zone,+now)).toThrow('未来')
})

import {letter} from './workspace'
it('消息草稿不捏造岗位或日期',()=>{
 const note=letter({...firm,position:null},'progress')
 expect(note).toContain('云帆招聘团队')
 expect(note).not.toMatch(/null|undefined|研发|\d/)
 expect(letter(firm,'offer')).toContain('「研发」岗位')
})
