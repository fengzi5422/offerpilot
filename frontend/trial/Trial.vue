<script setup lang="ts">
import {ref,computed} from 'vue'
import MailImport from './MailImport.vue'
import Tasks from '../src/pages/TasksPage.vue'
import Board from '../src/pages/ApplicationsPage.vue'
import Calendar from '../src/pages/CalendarPage.vue'
import Icon from '../src/components/Icon.vue'
import Modal from '../src/components/Modal.vue'
import TaskForm from '../src/components/TaskForm.vue'
import {followDraft} from '../src/workspace'
import {dayKey} from '../src/calendar'
import {snapshot,reset,openDemo,choices,record,invite,volatile,zone,type Outcome} from './store'

const tabs={inbox:'收件识别',tasks:'今日待办',board:'申请看板',calendar:'事件日历'}
const state=ref(snapshot()),page=ref('inbox'),editor=ref(false),revision=ref(0)
const outcome=computed(()=>state.value.outcome)
const suggestion={
 pending:'核对笔试参加记录',attended:'跟进笔试结果',missed:'查看是否有新笔试邀请'
}
const draft=computed(()=>{
 const app=state.value.applications[0]!
 return {...followDraft(app,dayKey(new Date(),zone)),title:suggestion[outcome.value]+' · '+app.company}
})
const calendarDay=ref(''),demo=ref(false)
function showCase(){
 openDemo()
 state.value=snapshot()
 demo.value=true
 window.scrollTo(0,0)
}
function navigate(to:string,day?:string){
 calendarDay.value=day||''
 demo.value=to==='review'&&state.value.applications[0]?.id==='campus'

 page.value=to==='review'?'inbox':to==='applications'?'board':to
 state.value=snapshot()
 window.scrollTo(0,0)
}
function choose(value:Outcome){record(value);state.value=snapshot()}
function restart(){
 if(!confirm('清空本标签页的待办、申请和邮件草稿？'))return
 reset();revision.value++;navigate('inbox')
}
</script>
<template>
<div class="app-shell web">
 <aside class="sidebar">
  <a href="./" class="brand" @click.prevent="navigate('inbox')"><span class="brand-mark"><Icon name="leaf" :size="25"/></span><span>OfferPilot<small>求职工作台 · 在线体验</small></span></a>
  <div class="nav-label">我的求职空间</div>
  <nav><button v-for="(label,key) in tabs" :key="key" :aria-label="label" :title="label" :aria-current="page===key?'page':undefined" :class="{active:page===key}" @click="navigate(key)"><Icon :name="key"/>{{label}}</button></nav>
  <div class="sidebar-note"><p>从一封通知开始，<br>安排下一步。</p><span>SenseNova · 人工核对</span></div>
  <a class="sidebar-help" href="../index.html#work/offerpilot/show">返回作品集 <Icon name="arrow" :size="16"/></a>
  <div class="local-status"><i/>网页版<span>1.2.0</span></div>
 </aside>
 <main>
  <header class="topbar">
   <a class="home" href="../index.html#work/offerpilot/show">‹ 作品集</a>
   <div class="top-actions">
    <button class="text-button" @click="restart"><Icon name="refresh" :size="15"/> 重置体验</button>
    <a class="button" download href="./OfferPilot-1.2.0-Windows-x64.exe"><Icon name="download" :size="16"/> 下载 Windows 版</a>
   </div>
  </header>
  <div class="privacy" role="status">{{volatile?'存储不可用，刷新后清空':'日程仅保存在当前标签页'}} · 不发提醒或邮件 · 请勿输入隐私信息</div>
  <MailImport v-show="page==='inbox'&&!demo" :key="revision" @navigate="navigate" @demo="showCase"/>
  <section v-if="page==='inbox'&&demo" class="page review">
   <button class="text-button" @click="demo=false">‹ 返回导入邮件</button>
   <div class="page-heading"><div><div class="page-eyebrow"><span class="tiny-line"/>真实邀请 · 已脱敏</div><h1>核对笔试邀请</h1></div>
    <button class="text-button" @click="navigate('board')">查看申请看板 <Icon name="arrow" :size="16"/></button>
   </div>
   <div class="review-grid">
    <article class="ticket">
     <div class="ticket-head"><span><Icon name="mail" :size="18"/> 校园招聘</span><span>在线笔试</span></div>
     <h2>{{invite.subject}}</h2>
     <div class="slot">
      <div class="stamp"><small>12 月</small><strong>16</strong></div>
      <div><strong>{{invite.start}} – {{invite.end}}</strong><span>{{invite.day}} · 周三 · 北京时间</span></div>
     </div>
     <div class="facts"><span>考试平台 <b>{{invite.platform}}</b></span><span>场次选择 <b>任选一场</b></span><span>预约状态 <b>未知</b></span></div>
    </article>
    <section class="next panel">
     <div class="eyeline"><span>场次已结束</span>参加情况</div>
     <h2>这场笔试参加了吗？</h2>
     <p>邀请中只列出一个可选场次。请按实际情况记录，选择后可随时修改。</p>
     <div class="options"><button v-for="(text,key) in choices" :key="key" :aria-pressed="outcome===key" @click="choose(key)">{{text}}</button></div>
     <div class="prompt" aria-live="polite">建议下一步 · {{suggestion[outcome]}}</div>
     <button class="button primary" @click="editor=true"><Icon name="plus" :size="17"/>安排跟进</button>
    </section>
    <section class="panel evidence"><h2>通知要点 <small>脱敏摘编</small></h2>
     <ol><li v-for="rule in invite.rules" :key="rule">{{rule}}</li></ol>
    </section>
    <section class="panel reasoning"><h2>为什么没有自动排进日历？</h2>
     <p>邮件只说明可选时段，无法确认是否预约或参加。岗位和下一场日期也没有给出。</p>
     <p>保存跟进后，你可以在待办里补充准备清单，或在日历导出 ICS 文件。</p>
     <button class="text-button" @click="navigate('tasks')">打开今日待办 <Icon name="arrow" :size="16"/></button>
    </section>
   </div>
  </section>
  <Tasks v-else-if="page==='tasks'" :key="revision" @navigate="navigate"/>
  <Board v-else-if="page==='board'"/>
  <Calendar v-else-if="page==='calendar'" :initial-day="calendarDay"/>
  <footer class="app-footer">邮箱同步和系统提醒可在 Windows 桌面版使用。</footer>
 </main>
 <Modal v-if="editor" title="安排跟进" @close="editor=false"><TaskForm :applications="state.applications" :draft="draft" @saved="editor=false;navigate('tasks')" @cancel="editor=false"/></Modal>
</div>
</template>
<style>
.web a{text-decoration:none}.web .home{font-size:14px;color:var(--green);font-weight:600}
.web .top-actions,.web .text-button,.review .button{display:inline-flex;align-items:center;gap:7px}
.web .privacy{font-size:12px;color:#365f51;padding:9px 16px;text-align:center;background:#e7f3eb;line-height:1.6}
.review{width:100%}.review-grid{display:grid;grid-template-columns:1.2fr 1fr;gap:20px}
.review h2{font-size:19px;font-weight:650;margin:0;line-height:1.55}
.review .ticket,.review .panel{border-radius:18px;padding:clamp(20px,2vw,34px)}
.review .ticket{background:radial-gradient(ellipse at right bottom,#256b59,transparent 64%),#114840;color:#fff;display:flex;flex-direction:column;justify-content:space-between}
.ticket-head,.ticket-head span,.slot,.facts,.eyeline{display:flex;align-items:center;gap:10px}
.ticket-head{justify-content:space-between;color:#b2ebd0;font-size:14px}
.review .ticket h2{font-size:clamp(21px,2vw,32px);margin:16px 0;color:white}
.ticket .slot{gap:20px;margin:8px 0 26px}.slot .stamp{display:grid;text-align:center;background:#c8f2cc;color:#15483a;padding:9px 16px;border-radius:13px}
.slot strong{font-size:clamp(23px,2.2vw,36px);font-weight:600;line-height:1.25}
.slot span{display:block;color:#cee4dc;font-size:13px;margin-top:6px}
.facts{border-top:1px dashed #ffffff56;padding-top:21px;gap:clamp(15px,3vw,48px);font-size:12px;color:#c2e1d4}
.facts b{display:block;color:white;font-size:16px;margin-top:5px}
.review .panel{background:white;border:1px solid var(--line)}
.review .eyeline{font-size:13px;color:var(--muted);margin-bottom:12px}
.eyeline span{color:#924017;background:#fff0dc;border-radius:6px;padding:5px 9px}
.review p,.review li{font-size:14px;line-height:1.8;color:#526963;margin:9px 0}
.review ol{margin:14px 0 0;padding-left:18px}.review li{padding-left:5px}.review li::marker{color:var(--green);font-weight:bold}
.review h2 small{font-size:12px;color:var(--muted);font-weight:400;margin-left:8px}
.options{display:flex;gap:7px;margin:16px 0}
.options button{background:#fff;border:1px solid #cdd9d3;padding:10px 4px;border-radius:9px;flex:1;font-size:14px;color:#355349}
.options button[aria-pressed=true]{background:#e1f5e8;color:#085641;border-color:#278265;font-weight:650}
.next .prompt{font-size:13px;margin:20px 0 10px;color:#325247}
.next .primary{width:100%;min-height:44px;justify-content:center}
.reasoning .text-button{margin-top:10px}
@media(max-width:1000px){.review-grid{grid-template-columns:1fr;gap:14px}}
@media(max-width:650px){.web .sidebar nav{grid-template-columns:repeat(4,minmax(0,1fr))}.web .top-actions .button,.web .text-button,.web .home{font-size:12px}.web .top-actions .button{padding:6px}.web .privacy{font-size:11px;padding:7px 4px}.review .page-heading{flex-direction:row;align-items:end}.review .page-heading .text-button{padding:0}.slot span{font-size:12px}.ticket .slot{gap:11px}.web .top-actions svg{display:none}.review h2{font-size:17px}}
</style>
