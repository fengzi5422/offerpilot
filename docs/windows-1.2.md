# Windows 1.2.0 安装与验收

1. 使用 Windows 10/11 x64，准备好 Microsoft Edge WebView2 Runtime 和 .NET Framework 4.6.2 或更高版本。安装包包含 Python 及编译好的前端。首次安装无需配置开发环境。
2. 旧用户先导出本地备份，再从托盘退出旧版。下载文件后在 PowerShell 运行 `Get-FileHash .\OfferPilot-1.2.0-Windows-x64.exe`，核对下方 SHA-256。安装程序未签名，系统可能提示未知发布者。哈希不符时不要运行。
3. 双击安装到当前用户目录，从桌面或开始菜单打开。进入「邮件提取 → 模型设置」，可填入 SenseNova 预设或设置兼容 OpenAI Chat Completions 的服务地址、模型名和个人 API Key。要求支持 JSON 输出。检查地址后勾选授权、启用、保存并测试连接。更换地址需重新输入密钥。密钥交给 Windows 凭据管理器保管。使用量和费用由所选服务商计取。
4. 粘贴或选择不超过 2 MB 的 EML、TXT 文件，检查并删除私人信息。每次识别一个公司和岗位，正文 10 至 6000 字。识别时将文字发送到选定模型。逐项核对日期、北京时间和地点，任选场次只选一场。确认后批量写入关联申请、待办和日历。重叠的重复记录会阻止整批写入。可在日历导出 ICS。
5. 卸载前先在模型设置中删除不再使用的密钥并退出托盘。通过 Windows 应用列表卸载，保留独立数据目录 `%LOCALAPPDATA%\OfferPilot`。若需回退，先保留数据副本，再从原版本恢复升级前备份。

SHA-256 `75a1d58a3a18f187f8b44e5e12126f8c40c7dd4af0c768fcb49420a8a48d77b4`

## Linux 交叉构建

准备 Node 22、Python 3.12、uv、packaging、MinGW-w64 x64 POSIX 编译器和 NSIS 3。以下命令在仓库根目录运行。安装程序使用固定哈希的 Python 3.12.10 官方嵌入包，并逐个检查 uv.lock 的发行文件摘要。依赖变化时需复核目标平台文件及包数量。重新构建的安装包需要计算自己的哈希。

```sh
(cd frontend && npm ci && npm run build && npm run build:trial)
python scripts/fetch_windows.py
python scripts/build_embedded.py
```

已在 Wine 11 下静默安装，验证嵌入式解释器、核心依赖和应用数据库初始化。Linux 上使用独立临时数据和真实 SenseNova 完成虚构邮件识别、确认、日历和申请看板检查。原生 Windows 窗口、系统凭据、托盘通知及开机启动仍需实机验收。
