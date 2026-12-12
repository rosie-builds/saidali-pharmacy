'use strict'
const fs = require('node:fs')
const path = require('node:path')

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms))

async function runShots (win, api, outDir) {
  fs.mkdirSync(outDir, { recursive: true })
  const wc = win.webContents
  const js = (code) => wc.executeJavaScript(code, true)
  const shot = async (name) => {
    const image = await wc.capturePage()
    fs.writeFileSync(path.join(outDir, name + '.png'), image.toPNG())
    console.log('shot', name)
  }
  const closeModal = async () => {
    await js(`(() => { const b = document.querySelector('.modal .close'); if (b) b.click(); return true })()`)
    await wait(350)
  }

  await wait(1400)
  await js(`window.__shot.go('dashboard')`)
  await wait(1000)
  await shot('01-dashboard')

  await js(`window.__shot.go('products')`)
  await wait(900)
  await shot('02-products')

  await js(`window.__shotProducts.openByBarcode('6281001001234')`)
  await wait(900)
  await shot('03-product-batches')
  await closeModal()

  await js(`window.__shot.go('pos')`)
  await wait(700)
  await js(`window.__shotPos.add('6281001001234', 2)`)
  await wait(250)
  await js(`window.__shotPos.add('6281001005678', 1)`)
  await wait(250)
  await js(`window.__shotPos.add('6281001020128', 2)`)
  await wait(250)
  await js(`window.__shotPos.add('6281001006784', 1)`)
  await wait(600)
  await shot('04-pos-mid-sale')

  await js(`window.__shotPos.openPay()`)
  await wait(800)
  await shot('05-pos-payment')

  const clicked = await js(`(() => { const b = document.querySelector('.modal-foot .btn-primary'); if (!b) return false; b.click(); return true })()`)
  await wait(1400)
  await shot('06-receipt')
  console.log('sale confirmed', clicked)
  await closeModal()

  await js(`window.__shot.go('inventory')`)
  await wait(800)
  await js(`window.__shotInventory.setTab('expiring')`)
  await wait(700)
  await shot('07-near-expiry')

  await js(`window.__shotInventory.setTab('expired')`)
  await wait(700)
  await shot('08-expired-stock')

  await js(`window.__shot.go('sales')`)
  await wait(800)
  await js(`window.__shotSales.openLatest()`)
  await wait(800)
  await shot('09-sales-list')

  await js(`window.__shot.go('reports')`)
  await wait(900)
  await js(`window.__shotReports.today()`)
  await wait(900)
  await shot('10-daily-report')
  await js(`window.__shotReports.setRange('${new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10)}', '${new Date().toISOString().slice(0, 10)}')`)
  await wait(900)
  await shot('11-sales-report-30d')
  await js(`window.__shotReports.tab('products')`)
  await wait(700)
  await shot('12-top-products')

  await js(`window.__shot.go('suppliers')`)
  await wait(800)
  await shot('13-suppliers')

  await js(`window.__shot.go('purchases')`)
  await wait(800)
  await shot('14-purchases')

  await js(`window.__shot.go('settings')`)
  await wait(800)
  await shot('15-settings')
}

module.exports = { runShots }
