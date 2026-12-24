# OfferPilot · 求职日程助手

把分散在招聘邮件里的笔试、面试和截止提醒整理成一份可核对的求职日程。适合同时跟进多家公司、需要在邮件原文和日历之间反复确认安排的求职者。

[在线体验](http://123.57.92.56:8000/portfolio/offerpilot/) · [下载 Windows x64 安装包](https://github.com/fengzi5422/offerpilot/raw/refs/heads/downloads/windows-1.2.0/releases/1.2.0/OfferPilot-1.2.0-Windows-x64.exe) · [安装与校验](docs/windows-1.2.md)

## 从一封邮件开始

1. 在「邮件提取」中粘贴招聘通知，或选择不超过 2 MB 的 EML、TXT 文件。发送前检查正文，移除身份信息、考试口令和私人链接。
2. 发起识别，对照原文核对公司、岗位、地点和北京时间。如果同一场考试提供多个可选时段，只勾选准备参加的一场。
3. 确认后查看「今日待办」与「事件日历」。在「申请看板」跟踪岗位进度，或将日程导出为 ICS。

例如，一封通知同时包含笔试和面试，确认两项后，日历中会出现两个事件。两项都关联同一份岗位申请，方便从看板回看下一步安排。

## 选择使用方式

| | 网页体验 | Windows 桌面版 |
|---|---|---|
| 邮件识别 | 使用站点提供的 SenseNova | 使用个人模型 API，支持 SenseNova 预设 |
| 数据保存 | 当前浏览器标签页，可重置 | 本机 SQLite，支持备份与恢复 |
| 日常跟进 | 核对、待办、看板和日历 | 另支持邮箱同步、托盘提醒和开机启动 |

公开体验站使用 HTTP，请只用脱敏示例。桌面端可先跳过邮箱配置，手动添加待办或使用规则解析。使用模型识别时，所选服务商会收到待分析的文字。

### 配置桌面端

使用 Windows 10/11 x64，需安装 WebView2 Runtime 和 .NET Framework 4.6.2 或更高版本。安装包已包含 Python 和编译后的界面，尚未签名，运行前请核对 [SHA-256](https://github.com/fengzi5422/offerpilot/blob/downloads/windows-1.2.0/releases/1.2.0/SHA256SUMS)。

在「邮件提取 → 模型设置」填写服务地址、模型名和 API Key。服务需兼容 OpenAI Chat Completions 并支持 JSON 输出。确认发送范围后启用、保存并测试连接。密钥存入 Windows 凭据管理器。切换服务地址时需要重新输入密钥。

## 技术实现

| 环节 | 实现方式 |
|---|---|
| 读取邮件 | [邮件导入组件](frontend/trial/MailImport.vue) 在本地解析文件，展示即将提交的文字，附件不随正文上传。 |
| 核对模型结果 | [共享提取逻辑](backend/app/review_core.py) 检查原文摘录、时刻和候选场次，用户可以修正或取消勾选。 |
| 批量入历 | [桌面服务](backend/app/mail_review.py) 在同一事务内关联申请并创建任务。发现重复事项时整批回退，避免只保存一部分。 |
| 运行与提醒 | [启动器](scripts/launcher.py) 通过 pywebview 打开 Vue 界面，FastAPI 仅监听本机回环地址。退出程序后暂停同步与提醒。 |

## 源码运行

准备 Python 3.12、uv 和 Node.js 22。在 Windows PowerShell 中从仓库根目录运行以下命令。开发数据位于 `.runtime/dev`，与安装版分开。

```powershell
./scripts/dev_start.ps1
```

运行 `./scripts/check.ps1` 执行自动化检查。网页体验版的构建与识别接口配置见[在线版说明](docs/public-trial.md)。
