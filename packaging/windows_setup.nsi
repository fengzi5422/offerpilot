Unicode true
Target amd64-unicode
!include "MUI2.nsh"
!include "x64.nsh"
Name "OfferPilot ${VERSION}"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\OfferPilot Desktop"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 8
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "OfferPilot"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "OfferPilot 求职工作台安装程序"
VIAddVersionKey "LegalCopyright" "OfferPilot"
!define MUI_WELCOMEPAGE_TITLE "安装 OfferPilot 求职工作台"
!define MUI_WELCOMEPAGE_TEXT "适用于 Windows 10 / 11 x64。已包含 Python 运行环境和完整界面。请先从托盘退出正在运行的 OfferPilot。安装和卸载都会保留你的本机数据。$\r$\n$\r$\n独立窗口需要 Microsoft Edge WebView2 和 .NET Framework 4.6.2 或更高版本。"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\payload\OfferPilot.exe"
!define MUI_FINISHPAGE_RUN_TEXT "打开 OfferPilot"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "需要 64 位 Windows。"
    Abort
  ${EndIf}
FunctionEnd

Section
  SetShellVarContext current
  SetRegView 64
  SetOutPath "$INSTDIR\payload"
  File /r "${PAYLOAD}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\OfferPilot.lnk" "$INSTDIR\payload\OfferPilot.exe"
  CreateShortcut "$SMPROGRAMS\OfferPilot.lnk" "$INSTDIR\payload\OfferPilot.exe"
  !define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OfferPilotDesktop"
  WriteRegStr HKCU "${KEY}" "DisplayName" "OfferPilot 求职工作台"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\payload\OfferPilot.exe"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  Delete "$DESKTOP\OfferPilot.lnk"
  Delete "$SMPROGRAMS\OfferPilot.lnk"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "OfferPilot"
  !include "${DELETE_LIST}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
