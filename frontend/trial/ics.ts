import type {Task} from '../src/types'
import {active} from '../src/workspace'

function stamp(value:string){return new Date(value).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'}
function summary(text:string){return text.replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&')}
function fold(line:string){
 let length=0,out=''
 for(const c of line){
  const bytes=new TextEncoder().encode(c).length
  if(length+bytes>75){out+='\r\n ';length=1}
  length+=bytes;out+=c
 }
 return out
}
export function exportCalendar(tasks:Task[]){
 const rows=tasks.filter(t=>active(t)&&t.confirmed&&(t.starts_at||t.due_at))
 if(!rows.length)throw new Error('请先保存有具体时间的待办，再导出日历。')
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//OfferPilot//Trial//ZH']
 for(const t of rows){
  const start=t.starts_at||t.due_at!
  lines.push('BEGIN:VEVENT','UID:'+t.id+'-'+Date.parse(start)+'@offerpilot.invalid',
   'DTSTAMP:'+stamp(new Date().toISOString()),'DTSTART:'+stamp(start))
  if(t.ends_at)lines.push('DTEND:'+stamp(t.ends_at))
  lines.push('SUMMARY:'+summary(t.title),'END:VEVENT')
 }
 return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n')
}
