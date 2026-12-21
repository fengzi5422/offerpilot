# OfferPilot 1.1 公开体验

浏览器打开 [在线工作台](http://123.57.92.56:8000/portfolio/offerpilot/)，可核对真实校招邀请的脱敏摘编、记录参加状态、手动创建跟进、关联申请、修改清单和导出日历。案例中 2026 年 12 月 16 日 19:00–21:00 按北京时间展示。未提供岗位、实际预约和到场记录。初始没有待办，场次结束不会触发逾期或自动生成下一场。

## 数据和运行范围

- 网页和桌面共享 Vue 待办、日历、看板及表单。独立的 Vite 入口把请求模块绑定到标签页内的存储适配器。网页不读取或写入桌面用户数据，不请求邮箱、模型或系统通知，不能预约和发送邮件。
- 只提供人工整理的通知摘编。没有收件人、原邮件或个性化链接。请勿输入私人资料。当前标签页的 sessionStorage 可通过重置清空，浏览器禁用存储时刷新清空。日期有具体时间且未完成的事项可导出 ICS。
- 作品集提供 Windows 1.1.0-rc.1 的独立 ZIP。Try-OfferPilot.cmd 使用桌面版的虚构演示数据，Start-OfferPilot.cmd 启动空白用户工作区。首次运行需 uv、联网与 WebView2。此处只核验现有 ZIP，不在 Linux 运行 Windows 启动文件。

## 构建与测试

在 frontend 运行 npm ci、npm test -- --maxWorkers=1、npm run build:trial。网页文件输出到 dist/web，桌面构建为 npm run build。服务器由 Fengzi-cloud/source 的发布工具部署，和作品集一起切换和回滚。桌面端口始终不向公网暴露。

在项目根目录运行下列检查。TEST_TOOLS 目录需准备独立的 Chromium、运行库、Puppeteer Core 及 Noto Sans SC 字体。

```sh
echo http://123.57.92.56:8000/portfolio/offerpilot/ | node scripts/check_trial.mjs .runtime/trial
```
