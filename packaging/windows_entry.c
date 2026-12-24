// Start only the signed embedded interpreter in this installation.
#define UNICODE
#include <windows.h>
#include <wchar.h>
int WINAPI wWinMain(HINSTANCE instance, HINSTANCE prev, PWSTR args, int show) {
    wchar_t root[MAX_PATH], exe[MAX_PATH], cmd[32768];
    DWORD len=GetModuleFileNameW(NULL,root,MAX_PATH);
    if (!len || len>=MAX_PATH || !wcsrchr(root,L'\\')) goto failed;
    *wcsrchr(root,L'\\')=0;
    if (swprintf(exe,MAX_PATH,L"%ls\\runtime\\pythonw.exe",root)<0) goto failed;
    if (swprintf(cmd,32768,L"\"%ls\" -B \"%ls\\scripts\\launcher.py\" %ls",exe,root,args)<0) goto failed;
    STARTUPINFOW si={sizeof(si)};
    PROCESS_INFORMATION pi={0};
    if (!CreateProcessW(exe,cmd,NULL,NULL,FALSE,0,NULL,root,&si,&pi)) goto failed;
    CloseHandle(pi.hThread);
    WaitForSingleObject(pi.hProcess,INFINITE);
    DWORD code=1;
    GetExitCodeProcess(pi.hProcess,&code);
    CloseHandle(pi.hProcess);
    return code;
failed:
    MessageBoxW(NULL,L"OfferPilot could not start. Please reinstall the full package.",L"OfferPilot",MB_ICONERROR);
    return 1;
}
