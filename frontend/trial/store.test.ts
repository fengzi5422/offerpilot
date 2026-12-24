import {beforeEach,it,expect} from 'vitest'
import {openDemo,request,record,reset,snapshot,zone} from './store'
import {temporalFromForm} from '../src/domain'
import {exportCalendar} from './ics'

beforeEach(()=>{reset();openDemo()})
const schedule=(title:string)=>request('/tasks','POST',{title,kind:'custom',priority:2,
 temporal:temporalFromForm('2026-12-23','10:00','custom',zone)})
it('a past optional session is never treated as attendance or a scheduled task',async()=>{
 expect(snapshot().outcome).toBe('pending')
 expect((await request('/workspace')).review_count).toBe(1)
 for(const value of ['attended','missed'] as const){
  record(value)
  expect((await request('/workspace')).review_count).toBe(0)
  expect(snapshot().tasks).toHaveLength(0)
  expect(()=>exportCalendar(snapshot().tasks)).toThrow()
 }
})
it('rejects stale edits, tracks changes and restores the initial case',async()=>{
 const t=await schedule('核实后续')
 await request('/applications/campus/link','POST',{task_id:t.id,expected_version:1,expected_task_version:1})
 await expect(request('/tasks/'+t.id+'/complete','POST',{expected_version:1})).rejects.toThrow()
 expect(snapshot().tasks[0]?.application_id).toBe('campus')
 await request('/tasks/'+t.id+'/complete','POST',{expected_version:2})
 expect(()=>exportCalendar(snapshot().tasks)).toThrow()
 reset()
 expect(snapshot().tasks).toHaveLength(0)
})
it('exports only confirmed active times and escapes ICS properties',async()=>{
 await schedule('核对,场次;\r\nATTENDEE:测试'+'跟进'.repeat(50))
 const ics=exportCalendar(snapshot().tasks)
 expect(ics).toContain('DTSTART:20261223T020000Z')
 expect(ics).not.toContain('\r\nATTENDEE:')
 for(const line of ics.split('\r\n'))expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
})
it('refuses executable URLs in trial meeting details',async()=>{
 await expect(request('/tasks','POST',{event_details:{meeting_url:'javascript:void(0)'}})).rejects.toThrow(/HTTPS/)
 expect(snapshot().tasks).toHaveLength(0)
})
