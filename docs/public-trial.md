# OfferPilot 在线邮件识别

[打开求职工作台](http://123.57.92.56:8000/portfolio/offerpilot/)

## 使用与数据范围

1. 粘贴一封招聘邮件，或选择一份不超过 2 MiB 的 EML、TXT 文件。也可以用虚构的星河科技示例试跑，或单独查看历史小红书通知。浏览器使用 PostalMime 本地解码 EML，提取主题和文字正文，不加载邮件网页、不发送附件。图片、扫描件和 Outlook MSG 请改为粘贴文本。
2. 当前站点使用 HTTP。只使用可以公开的脱敏文本，检查即将发送的内容并删除个人信息、登录信息、考试凭证及私人链接。辅助脱敏只能覆盖部分常见格式。点击识别后，浏览器仅向本站识别接口提交 10 至 6000 字的文字，服务经 HTTPS 请求知源同款 SenseNova 模型。应用不持久化原文或模型答复，不控制模型提供方的留存策略。
3. 对照原文摘录修改公司、岗位、地点、事项类型与时间。缺年份或仅有相对日期时补齐日期，按北京时间保存。过去、不完整和可选场次默认不勾选，同类任选场次最多选一项。每封按一家公司和岗位处理，多岗位请分开粘贴。最多返回八条。模型可能遗漏或误识别，请复查改期、取消与时区。
4. 确认后一次性保存勾选项，关联同公司同岗位的开放申请，重复时间和类型会拦截整批。日历跳到最早事项所在周，支持导出 ICS。未确认不生成任务。关闭标签页前导出，重置体验清除本页记录。工作台不会替用户预约、发邮件或触发系统提醒。[Windows 1.2.0](windows-1.2.md) 独立使用本地数据及用户自己的模型。

## 部署

前端使用 Node 22，在 frontend 运行 npm ci、npm test -- --maxWorkers=1、npm run build:trial。输出在 dist/web。作品集通过 Fengzi-cloud/source/scripts/offerpilot.mjs 复制三个文件并检查唯一网络调用和 EXE 校验值。桌面构建仍执行 npm run build。

从 1.2 起，online/install.py 将 backend/app/review_core.py 与 online/service.py 一起复制到服务目录。升级服务时必须同时更新这两个文件。

识别接口为 POST /portfolio/offerpilot/api/extract，通过 Unix 套接字连接独立容器。当前 0.25 核、96 MiB、单并发，单 IP 十分钟六次，服务每天 60 次上游请求，北京时间 08:00 重置。共享上游账号的总体配额。日志仅记录状态和耗时。每日次数保存在私有 state/usage.json。凭据不在 Git、网页或备份中。

以下命令从 OfferPilot 根目录执行。首次安装要求本机已有知源代理、Python 3.11 镜像、学习空间的只读 runtime_py 依赖、当前用户和容器挂载目录。安装脚本提取知源的三个模型配置字段，写入站点外权限 0600 的私有 JSON。凭据轮换时仅同步该文件，下一次请求重新读取。

```sh
python3 online/install.py
base="$HOME/.local/share/offerpilot-online"
docker compose -f "$base/compose.yaml" up -d --wait extract
python3 online/gateway.py add
curl --unix-socket "$HOME/projects/zhiyuan/shared/offerpilot/api.sock" http://localhost/health
docker compose -f "$base/compose.yaml" logs --tail 20 extract
```

后续仅更新服务时，先备份私有 app/service.py，再复制 online/service.py，重启 extract 并等待健康检查。网关脚本对候选配置做 nginx -t、备份、平滑重载和原有服务检查，检查失败恢复旧配置。勿重启知源。需回滚本次升级时先在作品集 source 执行 python3 ops/release.py 20261222-ee0065e，再回到 OfferPilot 执行 python3 online/gateway.py remove 和 docker compose -f ~/.local/share/offerpilot-online/compose.yaml stop extract。

## 验收

在 online 运行 ../.venv/bin/python -m unittest。浏览器测试依赖独立 TEST_TOOLS 目录的 Chromium、Puppeteer Core 及 Noto Sans SC。第二个脚本会真实调用两次模型，仅使用无个人信息的自造通知。

```sh
echo http://123.57.92.56:8000/portfolio/offerpilot/ | node scripts/check_trial.mjs .runtime/trial
echo http://123.57.92.56:8000/portfolio/offerpilot/ | node scripts/check_import.mjs .runtime/import
```
