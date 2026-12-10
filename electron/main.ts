import { app, BrowserWindow, ipcMain, Tray, nativeImage } from "electron"
// import { createRequire } from 'node:module'
import { fileURLToPath } from "node:url"
import path from "node:path"
import { Menu } from "electron"

// const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, "..")

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"]
export const MAIN_DIST = path.join(process.env.APP_ROOT, "dist-electron")
export const RENDERER_DIST = path.join(process.env.APP_ROOT, "dist")

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL
  ? path.join(process.env.APP_ROOT, "public")
  : RENDERER_DIST

let win: BrowserWindow | null
let tray: Tray | null = null
/**
 * 是否正在"真正退出"。
 *
 * 点击关闭按钮时我们只想隐藏窗口、把程序留在托盘，所以 close 事件里要阻止默认销毁。
 * 但用户从托盘菜单点"退出"、或系统关机时，必须能真的退出，
 * 否则窗口关不掉、进程永远留在后台。用这个标记区分两种意图。
 */
let isQuitting = false

function createWindow() {
  Menu.setApplicationMenu(null)
  win = new BrowserWindow({
    width: 1080,
    minWidth: 1080,
    height: 750,
    minHeight: 750,
    resizable: false,
    icon: path.join(process.env.VITE_PUBLIC, "electron-vite.svg"),
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
      // devTools: true,
    },
    frame: false,
  })
  win.setMovable(true)
  //控制台启用
  // win.webContents.openDevTools()

  /**
   * 点窗口关闭按钮 -> 只隐藏，不销毁。
   *
   * 注意不能只改 ipcMain 里的 "window-close"，因为用户按 Alt+F4、
   * 或在任务栏右键关闭，走的也是窗口的 close 事件，不走 IPC。
   * 统一在这里拦截，行为才一致。
   */
  win.on("close", (e) => {
    if (isQuitting) return
    e.preventDefault()
    win?.hide()
  })

  // Test active push message to Renderer-process.
  win.webContents.on("did-finish-load", () => {
    win?.webContents.send("main-process-message", new Date().toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, "index.html"))
  }
}

/**
 * 系统托盘。
 *
 * 窗口隐藏后必须给用户一个重新打开的入口，否则进程在后台却摸不到，
 * 会被当成"关不掉的流氓程序"。
 */
function createTray() {
  if (tray) return
  const iconPath = path.join(process.env.VITE_PUBLIC, "tray-icon.png")
  const icon = nativeImage.createFromPath(iconPath)
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
  tray.setToolTip("Music")

  const showWindow = () => {
    if (!win || win.isDestroyed()) {
      createWindow()
      return
    }
    // 从最小化/隐藏恢复都要走一遍，否则某些系统上窗口不会回到前台
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }

  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "显示主界面", click: showWindow },
      { type: "separator" },
      {
        label: "退出",
        click: () => {
          isQuitting = true
          app.quit()
        },
      },
    ]),
  )

  //Windows 习惯：单击托盘图标直接唤出窗口
  tray.on("click", showWindow)
}

// 隐藏到托盘后，窗口全关了也不能退出进程
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    // 原先是 app.quit()，会让"关闭按钮隐藏到托盘"完全失去意义：
    // 窗口一 hide，所有窗口都被判定为关闭，进程立刻退出。
    // 真正的退出交给托盘菜单的"退出"，它会把 isQuitting 置为 true。
  }
})

app.on("activate", () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  } else {
    win?.show()
    win?.focus()
  }
})

// 系统关机 / 注销时不要阻止退出
app.on("before-quit", () => {
  isQuitting = true
})

ipcMain.on("window-close", () => {
  // 隐藏到托盘，而不是销毁窗口
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  win?.hide()
})
ipcMain.on("window-minimize", () => {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  win?.minimize()
})

app.whenReady().then(() => {
  createWindow()
  createTray()
})
