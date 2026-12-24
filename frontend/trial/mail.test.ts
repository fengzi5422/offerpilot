import {it,expect,beforeEach} from 'vitest'
import {readMail,mask,prepare,type Recognition} from './mail'
import {reset,snapshot,confirmMail} from './store'
import {exportCalendar} from './ics'

const eml=(body:string)=>new File(['Subject: Job\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n'+body],'notice.eml')
const draft=():Recognition=>({company:'星河',position:'前端',events:[{
 kind:'written_exam',quote:'原文证据',location:'赛码',date:'2027-03-18',start:'19:00',end:'21:00',selected:true,optional:false
}]})
beforeEach(reset)
it('removes HTML tags, decodes numeric entities and ignores remote resources',async()=>{
 const value=await readMail(eml('<div>参&#x52A0;笔试 2027-03-18 19:00</div><img src="https://example.org/t">'))
 expect(value).toContain('参加笔试')
 expect(value).not.toContain('example.org')
})
it('masks common contact details and keeps the slot',()=>{
 expect(mask('尊敬的张先生，电话13800000000 me@example.com https://example.org/abc 19:00-21:00')).toBe('同学，电话[手机] [邮箱] [链接] 19:00-21:00')
})
it('rejects unsupported or empty uploads',async()=>{
 await expect(readMail(new File(['nonempty'],'file.msg'))).rejects.toThrow()
 await expect(readMail(new File([],'empty.txt'))).rejects.toThrow()
})
it('keeps only the confirmed application and converts Shanghai time to UTC',()=>{
 const d=draft()
 prepare(d)
 expect(snapshot().tasks).toEqual([])
 confirmMail(d)
 expect(snapshot().applications).toHaveLength(1)
 expect(JSON.stringify(snapshot())).not.toContain('原文证据')
 expect(exportCalendar(snapshot().tasks)).toContain('DTSTART:20270318T110000Z\r\nDTEND:20270318T130000Z')
})
it('rolls back the whole batch if one date was already saved',()=>{
 const d=draft()
 confirmMail(d)
 const before=snapshot()
 d.events.unshift({...d.events[0]!,kind:'interview'})
 expect(()=>confirmMail(d)).toThrow(/已有/)
 expect(snapshot()).toEqual(before)
})
it('requires a choice and refuses incomplete or inverted times',()=>{
 const d=draft(),e=d.events[0]!
 e.optional=true;d.events.push({...e,start:'20:00'})
 expect(()=>confirmMail(d)).toThrow(/一场/)
 e.selected=false;d.events[1]!.end='19:00'
 expect(()=>confirmMail(d)).toThrow(/晚于/)
 d.events[1]!.date=''
 expect(()=>confirmMail(d)).toThrow(/补齐/)
 expect(snapshot().tasks).toHaveLength(0)
})
