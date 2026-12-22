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
p.on('request',r=>{if(['xhr','fetch'].includes(r.resourceType()))errors.push('Unexpected API request')})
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
 await click('.demo-trigger')
 await p.waitForSelector('.ticket')
 assert.ok(await p.$eval('.ticket',e=>e.innerText.includes('小红书')&&e.innerText.includes('19:00 – 21:00')))
 await shot('offerpilot')
 await shot('compact',320)
 await shot('phone',390)
 await click('.options button:nth-child(3)')
 await click('.next .primary')
 assert.match(await p.$eval('.modal input',e=>e.value),/新笔试邀请/)
 await click('.modal-actions .primary')
 await p.waitForSelector('.task-row')
 await shot('tasks-mobile',390)
 await shot('offerpilot-tasks')
 await click('.task-main')
 await click('.preparation-heading button')
 await click('.check-item input')
 await click('.modal-actions .primary')
 assert.ok(await p.$('.preparation-meter'))
 await click('.task-checkbox')
 await click('.notice-line .text-button')
 await nav('申请看板')
 await p.waitForSelector('.application-card')
 await shot('board')
 await click('.application-card')
 await click('.letter summary')
 assert.match(await p.$eval('.letter textarea',e=>e.value),/小红书招聘团队/)
 await p.keyboard.press('Escape')
 await nav('事件日历')
 await click('details.advanced summary')
 await p.evaluate(()=>{URL.createObjectURL=blob=>{window.download=blob;return 'blob:test'};HTMLAnchorElement.prototype.click=()=>{}})
 await click('details.advanced button')
 assert.match(await p.evaluate(()=>window.download.text()),/SUMMARY:查看是否有新笔试邀请/)
 await p.reload({waitUntil:'domcontentloaded'})
 await click('.demo-trigger')
 await p.waitForSelector('.ticket')
 assert.equal(await p.$eval('.options [aria-pressed=true]',el=>el.textContent),'未参加')
 const q=await browser.newPage()
 await q.goto(url)
 await q.waitForSelector('.demo-trigger')
 await q.click('.demo-trigger')
 await q.waitForSelector('.ticket')
 assert.equal(await q.$eval('.options [aria-pressed=true]',el=>el.textContent),'待核对')
 await q.close()
 await click('.top-actions button')
 await nav('今日待办')
 assert.equal((await p.$$('.task-row')).length,0)
 assert.deepEqual(errors,[])
 console.log('PASS trial')
} catch(e){
 console.error(await p.evaluate(()=>document.body.innerText.slice(0,500)),errors)
 throw e
} finally {await browser.close()}
