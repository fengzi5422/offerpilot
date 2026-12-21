import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const url=fs.readFileSync(0,'utf8').trim()
const dir=path.resolve(process.argv[2])
const tools=path.resolve(process.env.TEST_TOOLS||'../Fengzi-cloud/tools/check')
const require=createRequire(path.join(tools,'package.json'))
const {default:puppeteer}=await import(pathToFileURL(require.resolve('puppeteer-core')))
fs.mkdirSync(dir,{recursive:true})
const browser=await puppeteer.launch({
  executablePath:process.env.CHROME_BIN||tools+'/chromium',pipe:true,headless:true,timeout:45000,
  env:{PATH:process.env.PATH,LANG:'C.UTF-8',HOME:tools,LD_LIBRARY_PATH:tools+'/lib'},
  args:['--disable-background-networking','--no-proxy-server','--disable-gpu','--disable-dev-shm-usage']})
const p=await browser.newPage()
p.setDefaultTimeout(20000)
const origin=new URL(url).origin
const fonts=tools+'/node_modules/@fontsource-variable/noto-sans-sc'
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('dialog',d=>d.accept())
await p.setRequestInterception(true)
p.on('request',r=>{
 const u=new URL(r.url())
 if(u.origin!==origin)return r.abort()
 if(!u.pathname.startsWith('/test-font/'))return r.continue()
 const file=path.resolve(fonts,u.pathname.slice(11))
 if(!file.startsWith(fonts+'/')||!fs.existsSync(file))return r.abort()
 return r.respond({contentType:file.endsWith('css')?'text/css':'font/woff2',body:fs.readFileSync(file)})
})
async function click(sel){await p.waitForSelector(sel,{visible:true});await p.click(sel);await pause(240)}
async function nav(name){await click('nav [aria-label="'+name+'"]')}
async function shot(name,width=1440){
 await p.setViewport({width,height:width<680?890:1000})
 await pause(550)
 await p.evaluate(()=>document.fonts.ready)
 await p.evaluate(()=>window.scrollTo(0,0))
 const w=await p.evaluate(()=>document.documentElement.scrollWidth)
 console.log(name,width,w)
 await p.screenshot({path:path.join(dir,name+'.png')})
 assert.ok(w<=width+1,name+' overflow')
}
try{
 await p.goto(url,{waitUntil:'domcontentloaded'})
 await p.addStyleTag({url:origin+'/test-font/index.css'})
 await p.addStyleTag({content:'body,button,input,select,textarea,.brand small{font-family:"Noto Sans SC Variable",sans-serif!important}'})
 await p.waitForSelector('.task-row')
 await shot('workspace')
 await shot('mobile',390)
 await shot('compact',320)
 await p.setViewport({width:1440,height:1000})
 await p.keyboard.press('/')
 assert.equal(await p.evaluate(()=>document.activeElement.type),'search')
 await p.type('input[type=search]','云帆 前端')
 assert.equal(await p.$$('.task-row').then(x=>x.length),2)
 await click('.result-note button')
 await click('.follow-item button')
 await p.waitForSelector('.modal')
 assert.ok(await p.$eval('.modal input',el=>el.value.includes('北辰工作室')))
 await shot('follow')
 await click('.modal-actions .primary')
 await p.waitForFunction(()=>document.querySelectorAll('.follow-item').length===1)
 await click('.task-checkbox')
 await click('.notice-line .text-button')
 await p.waitForFunction(()=>document.querySelector('.notice-line')?.innerText.includes('重新打开'))
 await click('.days button:nth-child(2)')
 await p.waitForSelector('.result-note')
 await click('.result-note button')
 await click('.numbers button:nth-child(3)')
 await p.waitForSelector('.tabs button.selected')
 assert.equal(await p.$eval('.tabs button.selected',b=>b.textContent),'待确认')
 await shot('inbox')
 await nav('申请看板')
 await p.waitForSelector('.board-record')
 await shot('board')
 await click('.gap-filter')
 assert.equal((await p.$$('.board-record')).length,1)
 await shot('board-mobile',375)
 await nav('事件日历')
 await p.waitForSelector('.calendar-grid')
 await shot('calendar')
 await nav('设置与诊断')
 await shot('settings-mobile',375)
 await nav('今日待办')
 await p.waitForSelector('.task-row')
 await click('.desk-actions .primary')
 await shot('form',320)
 await p.keyboard.press('Escape')
 await p.reload()
 await p.waitForSelector('.follow-item')
 assert.equal((await p.$$('.follow-item')).length,1)
 assert.deepEqual(errors,[])
 console.log('PASS')
} catch(e){
 console.error(e.message,errors)
 await p.screenshot({path:path.join(dir,'failure.png')})
 process.exitCode=1
}finally{await browser.close()}
