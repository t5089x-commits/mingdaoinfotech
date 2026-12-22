# WebLock 原始碼

| 檔案 | 用途 |
| --- | --- |
| `main.c` | 主程式：`WebLock.exe on` 套用白名單、`WebLock.exe off` 解除 |
| `app.manifest` | 宣告需要系統管理員權限（`requireAdministrator`） |
| `app.rc` | 把 manifest 編進 exe |
| `whitelist.txt` | 白名單範例 |

## 程式做的事

1. 讀取與 exe 同資料夾的 `whitelist.txt`（UTF-8 或 ANSI，一行一個網址，`#` 為註解）。
   每一行會自動整理（v1.0.1 起）：去掉頭尾空白（含不換行空白、全形空白、零寬字元）、
   `[文字](網址)` 取出網址、去掉 `http://`／`https://` 與結尾 `/`、重複的只留一筆；
   看不懂的行略過並寫進紀錄。
   檔案不存在或沒有任何網址時，**不套用限制**，直接結束。
2. 寫入（`on`）或刪除（`off`）以下登錄機碼：
   - `HKLM\SOFTWARE\Policies\Google\Chrome\URLBlocklist`、`URLAllowlist`
   - `HKLM\SOFTWARE\Policies\Microsoft\Edge\URLBlocklist`、`URLAllowlist`
3. 寫入執行紀錄 `C:\Users\Public\Documents\WebLock_log.txt`。

不連網、不常駐、不收集資料。

## 編譯

用 [Zig](https://ziglang.org/) 的 C 編譯器交叉編譯（v1.0.1 使用 Zig 0.17.1）：

```
zig cc -target x86-windows-gnu -O2 -municode -Wl,--subsystem,windows main.c app.rc -o WebLock.exe -lshell32 -ladvapi32
```

也可以用 MinGW-w64 或 Visual Studio 編譯（需把 `app.manifest` 一起嵌入）。
自行編譯的 exe 雜湊值會和 Release 公布的不同，這是正常的。

## 版本紀錄

| 版本 | 變更 |
| --- | --- |
| v1.0.1 | 白名單自動整理貼上的網址（連結格式、特殊空白、https://）；看不懂的行寫進紀錄；預設白名單改為本校實測版（含學校帳號 Google 登入） |
| v1.0.0 | 第一版 |
