/* WebLock.exe  —  Chrome / Edge 網址白名單
 *   WebLock.exe on   : 讀取同資料夾的 whitelist.txt，封鎖其他所有網址
 *   WebLock.exe off  : 移除限制
 * Log: C:\Users\Public\Documents\WebLock_log.txt
 */
#include <windows.h>
#include <shellapi.h>
#include <wchar.h>

#define MAXN 200
static const wchar_t *LOG = L"C:\\Users\\Public\\Documents\\WebLock_log.txt";
static const wchar_t *BASES[] = {
    L"SOFTWARE\\Policies\\Google\\Chrome",
    L"SOFTWARE\\Policies\\Microsoft\\Edge",
};

static void logw(const wchar_t *s) {
    HANDLE h = CreateFileW(LOG, FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL,
                           OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (h == INVALID_HANDLE_VALUE) return;
    char buf[4096]; DWORD w;
    int n = WideCharToMultiByte(CP_UTF8, 0, s, -1, buf, sizeof(buf), NULL, NULL);
    if (GetFileSize(h, NULL) == 0) WriteFile(h, "\xEF\xBB\xBF", 3, &w, NULL);
    if (n > 1) WriteFile(h, buf, n - 1, &w, NULL);
    WriteFile(h, "\r\n", 2, &w, NULL);
    CloseHandle(h);
}

static void clear_lists(void) {
    wchar_t k[300];
    for (int b = 0; b < 2; b++) {
        swprintf(k, 300, L"%s\\URLBlocklist", BASES[b]);
        RegDeleteKeyExW(HKEY_LOCAL_MACHINE, k, KEY_WOW64_64KEY, 0);
        swprintf(k, 300, L"%s\\URLAllowlist", BASES[b]);
        RegDeleteKeyExW(HKEY_LOCAL_MACHINE, k, KEY_WOW64_64KEY, 0);
    }
}

static int write_list(const wchar_t *base, const wchar_t *name, wchar_t **items, int n) {
    wchar_t k[300], vn[16]; HKEY h;
    swprintf(k, 300, L"%s\\%s", base, name);
    LONG r = RegCreateKeyExW(HKEY_LOCAL_MACHINE, k, 0, NULL, 0, KEY_SET_VALUE | KEY_WOW64_64KEY, NULL, &h, NULL);
    if (r != ERROR_SUCCESS) return (int)r;
    for (int i = 0; i < n; i++) {
        swprintf(vn, 16, L"%d", i + 1);
        RegSetValueExW(h, vn, 0, REG_SZ, (const BYTE *)items[i], (DWORD)((wcslen(items[i]) + 1) * sizeof(wchar_t)));
    }
    RegCloseKey(h);
    return 0;
}

/* 讀 whitelist.txt：UTF-8（有無 BOM 皆可）或 ANSI；# 開頭為註解 */
static int load_list(const wchar_t *path, wchar_t **out, wchar_t **storage) {
    HANDLE h = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    if (h == INVALID_HANDLE_VALUE) return -1;
    DWORD sz = GetFileSize(h, NULL), rd = 0;
    if (sz == INVALID_FILE_SIZE || sz > 1024 * 1024) { CloseHandle(h); return -1; }
    char *raw = (char *)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sz + 4);
    ReadFile(h, raw, sz, &rd, NULL); CloseHandle(h);
    char *p = raw; int len = (int)rd;
    if (len >= 3 && (unsigned char)p[0] == 0xEF && (unsigned char)p[1] == 0xBB && (unsigned char)p[2] == 0xBF) { p += 3; len -= 3; }
    UINT cp = CP_UTF8;
    int wl = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, p, len, NULL, 0);
    if (wl == 0 && len > 0) { cp = CP_ACP; wl = MultiByteToWideChar(CP_ACP, 0, p, len, NULL, 0); }
    wchar_t *w = (wchar_t *)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, (wl + 2) * sizeof(wchar_t));
    MultiByteToWideChar(cp, 0, p, len, w, wl);
    *storage = w;
    int n = 0;
    wchar_t *ctx = NULL;
    for (wchar_t *line = wcstok(w, L"\r\n", &ctx); line && n < MAXN; line = wcstok(NULL, L"\r\n", &ctx)) {
        while (*line == L' ' || *line == L'\t' || *line == 0xFEFF) line++;
        wchar_t *e = line + wcslen(line);
        while (e > line && (e[-1] == L' ' || e[-1] == L'\t')) *--e = 0;
        if (!*line || *line == L'#') continue;
        out[n++] = line;
    }
    return n;
}

int WINAPI wWinMain(HINSTANCE a, HINSTANCE b, PWSTR c, int d) {
    int argc; wchar_t **argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    wchar_t line[1024], user[256] = L"?"; DWORD ul = 256; GetUserNameW(user, &ul);
    SYSTEMTIME t; GetLocalTime(&t);
    BOOL elevated = FALSE; HANDLE tok;
    if (OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &tok)) {
        TOKEN_ELEVATION e; DWORD sz;
        if (GetTokenInformation(tok, TokenElevation, &e, sizeof(e), &sz)) elevated = e.TokenIsElevated;
        CloseHandle(tok);
    }
    logw(L"==================================================");
    swprintf(line, 1024, L"%04d-%02d-%02d %02d:%02d:%02d  user=%s  elevated=%s  mode=%s",
             t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, user,
             elevated ? L"YES" : L"NO", argc > 1 ? argv[1] : L"(none)");
    logw(line);

    if (argc < 2) { logw(L"用法：WebLock.exe on | off"); return 2; }

    if (_wcsicmp(argv[1], L"off") == 0) {
        clear_lists();
        logw(L"已解除網址限制（Chrome / Edge）。");
        return 0;
    }
    if (_wcsicmp(argv[1], L"on") != 0) { logw(L"未知參數，請用 on 或 off"); return 2; }

    /* whitelist.txt 與 exe 同資料夾 */
    wchar_t path[MAX_PATH];
    GetModuleFileNameW(NULL, path, MAX_PATH);
    wchar_t *slash = wcsrchr(path, L'\\');
    if (slash) wcscpy(slash + 1, L"whitelist.txt");
    swprintf(line, 1024, L"白名單檔：%s", path); logw(line);

    wchar_t *items[MAXN]; wchar_t *storage = NULL;
    int n = load_list(path, items, &storage);
    if (n <= 0) {
        logw(n < 0 ? L"錯誤：找不到 whitelist.txt，未套用限制（避免全部網站被擋）。"
                   : L"錯誤：whitelist.txt 沒有任何網址，未套用限制。");
        return 3;
    }

    clear_lists();
    wchar_t *star[1] = { L"*" };
    int fail = 0;
    for (int bi = 0; bi < 2; bi++) {
        int r1 = write_list(BASES[bi], L"URLBlocklist", star, 1);
        int r2 = write_list(BASES[bi], L"URLAllowlist", items, n);
        swprintf(line, 1024, L"%s：%s", bi == 0 ? L"Chrome" : L"Edge",
                 (r1 || r2) ? L"寫入失敗（權限不足？）" : L"已套用");
        logw(line);
        if (r1 || r2) fail = 1;
    }
    for (int i = 0; i < n; i++) { swprintf(line, 1024, L"  允許 %d：%s", i + 1, items[i]); logw(line); }
    if (fail) { clear_lists(); logw(L"有寫入失敗，已全部還原。"); return 4; }
    logw(L"完成。已開著的瀏覽器若未立即生效，請重新開啟瀏覽器。");
    return 0;
}
