# 1.1.0-rc.1 验收与恢复记录

2026-12-22。基线为 fengzi5422/offerpilot 的 18c3650。本地工作分支 upgrade/action-workspace。测试环境为 2 核共享 Linux、Python 3.12.15、Node 22.20.0、Chromium 138。未改动对外网关、学习空间和知源。未启用用户邮箱或真实模型。

## 实测结果

|范围|验证结果|
|---|---|
|依赖|原锁中 tinyglobby 0.2.27 下载返回 404。使用 npm overrides 指定有相同完整性校验值的 0.2.17，npm ci 恢复，未关闭完整性检查。Python 依赖按 uv.lock 安装。|
|后端、桌面协议、版本|452 项通过。一次浏览器与 Python 同跑时，后台收件未在 40 秒内完成。原阈值下独立重跑收件 2 项通过，随后全量串行运行 452 项通过，约 122 秒。并行负载是可能原因，尚未证明。测试客户端有一条 Starlette 对 httpx 适配器的弃用警告。|
|前端|82 项通过。vue-tsc、Vite 生产构建以及 Ruff 检查通过。覆盖跨午夜面试、夏令时重叠与空缺、冲突边界、跨页汇总、独立上传标识和消息草稿。|
|数据一致性|独立数据库验证 240 条摘要、创建和重试只落一条记录、失效版本及已关闭岗位拒绝、已删除准备项不计数。汇总不含会议链接、邮件正文、备注和准备项原文。|
|列表开销|相同 240 条数据下，申请列表 SELECT 从 721 次降到 4 次，任务列表从 242 次降到 3 次。邮件列表的 6 封样本读取 2 次，按任务最新时间排序。详见设计文档及脚本。|
|批量邮件|临时数据库实测 4 个输入，两个不同的有效 EML、一个空文件以及一封重复邮件。三个有效输入处理成功，空文件单独提示，仅新增两封。失败文件不会中断后续导入。|
|恢复|保留旧 Git 历史、独立候选目录和临时试用入口。回退见 [使用说明](quickstart-1.1.md)。|

## 复现

在本地受信任环境按以下顺序执行，避免同时启动多个浏览器或测试进程。浏览器测试需要独立的 Chromium、puppeteer-core 和 Noto Sans SC 测试字体，TEST_TOOLS 指向其目录，CHROME_BIN 可指定浏览器。试用本身无需这些测试包。

```sh
uv sync --frozen
uv run --frozen python -m pytest backend/tests scripts/test_runtime.py scripts/test_desktop.py scripts/test_release.py -q
uv run --frozen ruff check backend scripts
PYTHONPATH=backend uv run --frozen python scripts/benchmark_workspace.py
cd frontend
npm ci
npm test -- --maxWorkers=1
npm run build
cd ..
uv run --frozen python scripts/try_workspace.py --verify .runtime/verified
```

## 边界

界面导览为虚构档案实测截图。功能试用需启动包内的本机服务。Windows 桌面窗口、托盘、凭据、真机提醒和安装升级仍待 Windows 实测。没有发布新的 EXE，也没有将源码或业务数据上传。没有模拟真实邮件准确率或承诺整机性能翻倍。本次没有重新执行七天运行和真人试用。

## 交互验收

最终浏览器用例通过。覆盖 1440、390、375、320 像素宽度，检查横向越界及搜索框内文字边界。实测快捷搜索、七天筛选、跟进预填和保存、完成及恢复、取消及恢复、待确认入口、按发件人和主题联合检索、混合文件导入、无下一步筛选、消息草稿切换与保留、从日历自动带入日期、关闭弹窗与刷新后任务保留。试用服务使用单独的临时数据库和随机回环端口，结束后不保留试用档案。
