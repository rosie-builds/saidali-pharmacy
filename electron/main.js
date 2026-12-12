'use strict'
const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { openDatabase } = require('./db')
const { createApi } = require('./api')
const { seedDemoData, isSeeded } = require('./seed')

const isShots = process.argv.includes('--shots')
const isBench = process.argv.includes('--bench')

if (process.env.SAIDALI_USER_DATA) app.setPath('userData', process.env.SAIDALI_USER_DATA)
else if (isShots) app.setPath('userData', path.join(app.getPath('temp'), 'saidali-shots'))
else if (isBench) app.setPath('userData', path.join(app.getPath('temp'), 'saidali-bench'))

app.disableHardwareAcceleration()
app.setAppUserModelId('com.instinct.saidali')

let mainWindow = null
let db = null
let api = null

const dbFile = () => path.join(app.getPath('userData'), 'saidali.db')

function swapDatabase (tmpPath) {
  const target = dbFile()
  try { db.close() } catch (e) { /* already closed */ }
  const backup = `${target}.before-import-${Date.now()}`
  if (fs.existsSync(target)) fs.renameSync(target, backup)
  for (const suffix of ['-wal', '-shm']) fs.rmSync(target + suffix, { force: true })
  fs.renameSync(tmpPath, target)
  db = openDatabase(target)
  return db
}

function openAppDatabase () {
  fs.mkdirSync(app.getPath('userData'), { recursive: true })
  db = openDatabase(dbFile())
  api = createApi({ db, dbFile: dbFile(), reopen: swapDatabase })
  return api
}

function buildMenu () {
  const template = [
    {
      label: 'ملف',
      submenu: [
        { label: 'إعادة تحميل', role: 'reload' },
        { type: 'separator' },
        { label: 'خروج', role: 'quit' }
      ]
    },
    {
      label: 'تحرير',
      submenu: [
        { role: 'undo', label: 'تراجع' },
        { role: 'redo', label: 'إعادة' },
        { type: 'separator' },
        { role: 'cut', label: 'قص' },
        { role: 'copy', label: 'نسخ' },
        { role: 'paste', label: 'لصق' },
        { role: 'selectAll', label: 'تحديد الكل' }
      ]
    },
    {
      label: 'عرض',
      submenu: [
        { role: 'zoomIn', label: 'تكبير' },
        { role: 'zoomOut', label: 'تصغير' },
        { role: 'resetZoom', label: 'الحجم الطبيعي' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'شاشة كاملة' },
        { role: 'toggleDevTools', label: 'أدوات المطور' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow () {
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 940,
    minWidth: 1180,
    minHeight: 700,
    show: false,
    useContentSize: true,
    backgroundColor: '#F2F5F1',
    title: 'صيدلي — نظام إدارة الصيدلية',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.on('closed', () => { mainWindow = null })

  mainWindow.webContents.on('console-message', (...args) => {
    const detail = args[1] && typeof args[1] === 'object' ? args[1] : { level: args[1], message: args[2], lineNumber: args[3], sourceId: args[4] }
    console.log('[renderer]', detail.level, detail.message, detail.sourceId || '', detail.lineNumber || '')
  })
  mainWindow.webContents.on('preload-error', (event, preloadPath, error) => {
    console.error('[preload-error]', preloadPath, error)
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault()
  })
}

function registerIpc () {
  ipcMain.handle('api', (event, request) => {
    try {
      const { method, payload } = request || {}
      return { ok: true, data: api.handle(method, payload) }
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) }
    }
  })

  ipcMain.handle('dialog:save', async (event, options = {}) => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: options.title || 'حفظ الملف',
      defaultPath: options.defaultPath,
      filters: options.filters || [{ name: 'كل الملفات', extensions: ['*'] }]
    })
    return result.canceled ? null : result.filePath
  })

  ipcMain.handle('dialog:open', async (event, options = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options.title || 'اختيار ملف',
      properties: ['openFile'],
      filters: options.filters || [{ name: 'كل الملفات', extensions: ['*'] }]
    })
    return result.canceled || !result.filePaths.length ? null : result.filePaths[0]
  })

  ipcMain.handle('app:print', async () => {
    if (!mainWindow) return { ok: false }
    return await new Promise((resolve) => {
      mainWindow.webContents.print({ silent: false, printBackground: true }, (success, reason) => {
        resolve({ ok: success, reason })
      })
    })
  })

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    dbFile: dbFile(),
    userData: app.getPath('userData'),
    electron: process.versions.electron,
    node: process.versions.node
  }))
}

app.requestSingleInstanceLock()
app.on('second-instance', () => {
  if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus() }
})

app.whenReady().then(async () => {
  openAppDatabase()

  if (isBench) {
    const { runBench } = require('./bench')
    const result = runBench()
    console.log(JSON.stringify(result, null, 2))
    app.exit(0)
    return
  }

  if (process.argv.includes('--selftest')) {
    const { runSelfTest } = require('./selftest')
    const result = runSelfTest()
    console.log(JSON.stringify(result, null, 2))
    app.exit(result.failed ? 1 : 0)
    return
  }

  if ((isShots || process.argv.includes('--seed-demo')) && !isSeeded(db)) {
    seedDemoData(db, { reset: true })
  }

  buildMenu()
  registerIpc()
  createWindow()

  if (isShots) {
    mainWindow.webContents.once('did-finish-load', async () => {
      const { runShots } = require('./shots')
      try {
        await runShots(mainWindow, api, path.join(__dirname, '..', 'docs', 'screenshots'))
        console.log('SHOTS_DONE')
      } catch (err) {
        console.error('SHOTS_FAILED', err)
      }
      app.exit(0)
    })
  }
})

app.on('window-all-closed', () => {
  try { if (db) db.close() } catch (e) { /* noop */ }
  app.quit()
})
