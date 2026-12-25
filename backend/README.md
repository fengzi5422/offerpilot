# OfferPilot · 桌面端服务

[桌面启动器](../scripts/launcher.py) 调用 [`create_app`](app/main.py) 启动 FastAPI，在本机提供 Vue 界面和 `/api/v1` 接口。服务使用 SQLite 管理求职申请、邮件、日程、准备清单和提醒。

## 从一封邮件到日程

1. 在「邮件提取 → 模型设置」选择 SenseNova 预设，或填写兼容 OpenAI Chat Completions 且支持 JSON 输出的模型地址、名称和个人 API Key。确认发送范围并启用配置。
2. 粘贴招聘邮件，或导入 EML、TXT 文件。在预览中选择需要识别的正文，移除个人信息、考试口令和专属链接。
3. [识别服务](app/mail_review.py) 调用配置的模型，[提取规则](app/review_core.py) 校验原文依据、时间和候选场次。用户对照原文核对公司、岗位、地点和时间，勾选参加的场次。
4. 确认后，服务在同一事务内关联申请并创建任务。用户可以在[申请看板](app/application_board.py)跟进进度，在[日历](app/events.py)查看安排，或[导出 ICS](app/icalendar.py)。

例如，一封邮件提供两个可选笔试场次时，勾选其中一场即可。若同一岗位还有一场面试，可将两项日程关联到同一份求职申请。

## 接口导航

以下路径均相对于 `/api/v1`，请求参数与响应结构见[路由实现](app/api.py)。

| 模块 | 主要接口 | 用途 |
|---|---|---|
| 会话 | `POST /session/bootstrap`、`GET /session` | 用启动凭据建立并读取本机会话 |
| 模型 | `GET /integrations/ai`、`PATCH /integrations/ai`、`POST /integrations/ai/test` | 读取、保存配置并检查连接 |
| 邮件确认 | `POST /mail-review/extract`、`POST /mail-review/confirm` | 提取候选信息，提交用户确认后的事项 |
| 收件箱 | `POST /emails/import`、`POST /sync/trigger`、`GET /reviews` | 导入 EML、同步邮箱、查看候选事项 |
| 求职进度 | `GET /applications`、`GET /tasks`、`GET /tasks/{task_id}/preparations` | 查看岗位、任务和准备清单 |
| 日历 | `GET /calendar`、`GET /calendar/export` | 按起止时间和时区查询，导出 ICS |
| 提醒 | `GET /notifications`、`POST /reminders/{reminder_id}/snooze` | 查看通知和稍后提醒 |
| 数据管理 | `POST /backups`、`POST /exports`、`GET /jobs/{job_id}` | 创建备份、导出数据、查看处理进度 |

## 对接桌面客户端

- **读取与分页**　单项响应包含 `data` 和 `request_id`，列表响应增加 `next_cursor`。通过游标分批读取邮件与任务。
- **日程写入**　任务优先级为 1、2 或 3。仅含日期的任务保留日期精度，带时刻的任务按指定时区处理。更新任务时提交 `expected_version` 和 `changes`。确认邮件时可用 UUID 格式的 `Idempotency-Key` 标识同一次操作。
- **邮箱同步**　[账号服务](app/accounts.py) 通过加密的 IMAP 连接只读访问收件箱，使用 UID 游标增量获取邮件。首次同步可选择最近 14 天、30 天或从当前时刻开始。
- **收件箱复核**　调用 `POST /emails/{message_id}/review`，提交 `expected_version` 与 `decisions`。每条决定包含 `candidate_id` 和 `action`，可选择 `accept`、`edit` 或 `ignore`。改期通知可通过 `POST /emails/{message_id}/resolve-change` 关联原任务。
- **异步作业**　收件箱 EML 导入支持最大 10 MiB 的文件。导入、导出和备份接口返回 `job_id`，完成后可通过 `result.message_id` 查看邮件，或用 `result.artifact_id` 获取导出文件。

## 会话与存储

- **本机访问**　启动器为每次启动生成一次性凭据。会话使用 HttpOnly 和 SameSite Strict Cookie。写入接口校验请求来源和 CSRF 令牌，详见[会话模块](app/security.py)。
- **模型与邮箱**　Windows 凭据管理器保存密钥。启用模型识别后，选定的正文会发送给所配置的模型服务。[邮箱模块](app/mail.py) 将邮件解析为文本，供规则提取与人工核对。
- **任务与提醒**　任务更新使用版本号协调写入。[提醒服务](app/reminders.py) 根据任务时间、时区和静默时段安排通知，用户可在通知中心查看记录。
- **备份与恢复**　[数据工具](app/data_tools.py) 使用 SQLite 快照生成备份。恢复时先调用 `POST /restores/validate`，再通过 `GET /restores/{id}` 核对清单并取得确认令牌。提交 `POST /restores/{id}/apply` 后，从桌面启动器重新进入应用并授权邮箱。
- **数据库结构**　SQLAlchemy 管理数据访问，Alembic 按[迁移脚本](migrations/versions/)更新表结构。

## 本地开发

准备 Python 3.12、uv 和 Node.js 22。在仓库根目录打开 Windows PowerShell，运行开发启动脚本。开发数据保存在 `.runtime/dev`。

```powershell
./scripts/dev_start.ps1
```

在另一个终端使用项目虚拟环境运行后端检查。

```powershell
.venv/Scripts/python.exe -m pytest backend/tests -q
.venv/Scripts/python.exe -m ruff check backend
```

[项目首页](../README.md) · [Windows 安装指南](../docs/windows-1.2.md) · [网页体验版](../docs/public-trial.md)
