const {chromium}=require(process.env.UI_TEST_MODULE);
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--no-sandbox']});
 try {
 const ctx=await browser.newContext({viewport:{width:414,height:896},acceptDownloads:true});
 const page=await ctx.newPage();page.setDefaultTimeout(12000);
 const button=(s)=>page.getByRole('button',{name:s,exact:true});
 await page.goto('http://127.0.0.1:8787/');
 await button('Ahorros').click();await button('Anotar ahorro').click();
 await page.getByLabel('Monto que apartaste (USD)').fill('3');await button('Guardar ahorro').click();
 await page.getByText('Te faltan 97,00 USD').waitFor();
 await button('Activar PIN').click();await page.getByLabel('Nuevo PIN').fill('613948');await page.getByLabel('Repite el PIN').fill('613948');
 await button('Ver clave de recuperación').click(); const recovery=await page.locator('.recovery-code').innerText();
 await page.getByLabel(/último grupo/).fill(recovery.slice(-4));await button('Activar PIN').click();await button('Desbloquear').waitFor();
 assert.equal(await page.getByText('Te faltan 97,00 USD').count(),0);
 await page.getByLabel('PIN',{exact:true}).fill('000000');await button('Desbloquear').click();
 await page.getByRole('alert').waitFor();
 await page.getByLabel('PIN',{exact:true}).fill('613948');await button('Desbloquear').click();
 await button('Ahorros').click();await page.getByText('Te faltan 97,00 USD').waitFor();
 await button('Copia de seguridad').click();const saved=page.waitForEvent('download');
 await page.getByRole('link',{name:'Descargar copia'}).click();const download=await saved;
 const path=require('node:path').join(process.env.RUNNER_TEMP,'synthetic-backup.json');await download.saveAs(path);
 const raw=require('node:fs').readFileSync(path,'utf8');assert.equal(JSON.parse(raw).format,'mi-libreta/cifrada/1');assert(!raw.includes('savings'));
 await button('Cerrar').click();await page.reload();await button('Olvidé mi PIN').click();
 await page.getByLabel('Clave de recuperación',{exact:true}).fill(recovery);await page.getByLabel('Nuevo PIN').fill('781395');await page.getByLabel('Repite el PIN').fill('781395');
 await button('Guardar nuevo PIN').click();await button('Desbloquear').waitFor();
 await page.getByLabel('PIN',{exact:true}).fill('781395');await button('Desbloquear').click();
 await button('Ahorros').click();await page.getByText('Te faltan 97,00 USD').waitFor();
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await button('Desbloquear').waitFor();
 const other=await browser.newContext();const p=await other.newPage();await p.goto('http://127.0.0.1:8787/');
 await p.getByRole('button',{name:'Copia de seguridad'}).click();await p.locator('input[type=file]').setInputFiles(path);
 await p.getByLabel('Clave de recuperación de la copia').fill(recovery);
 await p.getByRole('button',{name:'Abrir copia cifrada'}).click();await p.getByRole('button',{name:'Confirmar restauración'}).click();
 await p.getByRole('button',{name:'Ahorros',exact:true}).click();await p.getByText('Te faltan 97,00 USD').waitFor();
 console.log('Mobile UI, setup, wrong PIN, persisted data, background lock, recovery, secure export and restore passed.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});