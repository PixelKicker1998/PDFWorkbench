// Run separately against pnpm preview. This script never downloads files.
import {chromium,expect} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {PDFDocument} from 'pdf-lib';
const executablePath=process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({executablePath,headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 // Simulate missing recent APIs: the compatibility build must supply these.
 await context.addInitScript(()=>{
  Object.defineProperty(ReadableStream.prototype,Symbol.asyncIterator,{value:undefined,writable:true,configurable:true});
  for(const [object,key] of [[Map.prototype,'getOrInsertComputed'],[Promise,'try'],[Math,'sumPrecise']])
   Object.defineProperty(object,key,{value:undefined,writable:true,configurable:true});
 });
 const page=await context.newPage();page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(process.env.APP_URL||'http://127.0.0.1:4173/');
 await page.getByRole('button',{name:'Mit Beispieldokument ausprobieren'}).click();
 await expect(page.locator('.stage canvas').first()).toBeVisible();
 await expect(page.locator('.stage .textLayer span').first()).toBeVisible();
 mkdirSync('test-results',{recursive:true});
 await page.getByRole('button',{name:'Dokument durchsuchen (⌘ F)'}).click();
 await page.getByRole('textbox',{name:'Suchtext'}).fill('Dokument');
 await expect(page.locator('.search-count')).toHaveText('1 / 12 Treffer');
 expect(await page.locator('.stage .search-hit').first().textContent()).toBe('dokument');
 await page.getByRole('button',{name:'Nächster Treffer',exact:true}).click();
 await expect(page.locator('.search-count')).toHaveText('2 / 12 Treffer');
 await page.getByRole('button',{name:'Vorheriger Treffer',exact:true}).click();
 await expect(page.locator('.search-count')).toHaveText('1 / 12 Treffer');
 await page.screenshot({path:'test-results/search.png'});
 await page.getByRole('button',{name:'Suche schließen'}).click();
 // A rotation must not replace an unrelated page's canvas or reload the document.
 await page.locator('.stage [data-page="2"]').scrollIntoViewIfNeeded();
 await expect(page.locator('.stage [data-page="2"] canvas')).toBeVisible();
 const secondCanvas=await page.locator('.stage [data-page="2"] canvas').elementHandle();
 await page.getByRole('button',{name:'Auswahl um 90° drehen',exact:true}).click();
 expect(await page.locator('.stage [data-page="2"] canvas').evaluate((node,previous)=>node===previous,secondCanvas)).toBe(true);
 expect(await page.locator('.stage .page-wrap').count()).toBe(4);
 await page.getByRole('button',{name:'Bilder',exact:true}).click();
 await expect(page.getByText('1 Bildobjekte gefunden',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/Eingebettetes Bild 1.*4 Verwendungen/})).toBeVisible();
 await page.screenshot({path:'test-results/gallery.png'});
 await page.locator('.image-gallery input[type=file]').setInputFiles('test-results/replacement.png');
 await expect(page.getByRole('button',{name:/Eingebettetes Bild 1.*120 × 70 px/})).toBeVisible();
 await page.getByRole('button',{name:'Bildgalerie schließen'}).click();
 await page.getByRole('button',{name:'Rückgängig (⌘ Z)',exact:true}).click();
 await page.getByRole('button',{name:'Bilder',exact:true}).click();
 await expect(page.getByRole('button',{name:/Eingebettetes Bild 1.*240 × 140 px/})).toBeVisible();
 await page.getByRole('button',{name:'Bildgalerie schließen'}).click();
 await page.getByRole('button',{name:'PNG',exact:true}).click();
 await expect(page.getByRole('button',{name:'PNG herunterladen',exact:true})).toBeVisible();
 await page.getByRole('radio',{name:'Alle Seiten (4)',exact:true}).check();
 await expect(page.getByRole('button',{name:'4 Seiten als ZIP herunterladen',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'PNG-Export schließen',exact:true}).click();
 // Every top menu opens on click, stays open over its items, and closes on leave.
 for(const name of ['Datei','Bearbeiten','Ansicht','Dokument','Werkzeuge','Export','Einstellungen']){
  const trigger=page.locator('.menubar nav').getByRole('button',{name,exact:true});
  await trigger.hover(); await expect(page.locator('.dropdown')).toHaveCount(0);
  await trigger.click(); await expect(page.locator('.dropdown')).toBeVisible();
  await page.locator('.dropdown button').first().hover(); await expect(page.locator('.dropdown')).toBeVisible();
  await page.locator('.brand').hover(); await expect(page.locator('.dropdown')).toHaveCount(0);
 }
 const imported=await PDFDocument.create(); imported.addPage([400,500]);
 const upload={name:'import.pdf',mimeType:'application/pdf',buffer:Buffer.from(await imported.save())};
 const fileInput=page.locator('.app > input[type=file]');
 await fileInput.setInputFiles(upload);
 await expect(page.getByRole('dialog',{name:'Dateien öffnen',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Anhängen',exact:true})).toBeFocused();
 await page.getByRole('button',{name:'Abbrechen',exact:true}).click();
 await expect(page.locator('.doc-tab')).toHaveCount(1);
 await expect(page.locator('.stage .page-wrap')).toHaveCount(4);
 await fileInput.setInputFiles(upload);
 await page.getByRole('button',{name:'Anhängen',exact:true}).click();
 await expect(page.locator('.doc-tab')).toHaveCount(1);
 await expect(page.locator('.stage .page-wrap')).toHaveCount(5);
 await page.getByRole('button',{name:'Rückgängig (⌘ Z)',exact:true}).click();
 await expect(page.locator('.stage .page-wrap')).toHaveCount(4);
 await page.getByRole('button',{name:'Wiederholen (⌘ ⇧ Z)',exact:true}).click();
 await expect(page.locator('.stage .page-wrap')).toHaveCount(5);
 await fileInput.setInputFiles(upload);
 await page.getByRole('button',{name:'Als neues Dokument öffnen',exact:true}).click();
 await expect(page.locator('.doc-tab')).toHaveCount(2);
 await expect(page.locator('.stage .page-wrap')).toHaveCount(1);
 await expect(page.locator('.stage canvas')).toBeVisible();
 await fileInput.setInputFiles(upload);
 await page.keyboard.press('Escape');
 await expect(page.locator('.import-dialog')).toHaveCount(0);
 await expect(page.locator('.doc-tab')).toHaveCount(2);
 await page.setViewportSize({width:390,height:844});
 if(await page.locator('.right-sidebar').count())await page.getByRole('button',{name:'Werkzeugansicht umschalten',exact:true}).click();
 await page.getByRole('button',{name:'Seitenleiste schließen',exact:true}).click().catch(()=>{});
 await page.screenshot({path:'test-results/mobile-document.png'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(errors).toEqual([]);
 writeFileSync('test-results/browser.json',JSON.stringify({result:'passed',checks:['Exakte Treffer','Einzelschritt-Navigation','Stabile Vorschauseiten','Bildgalerie und Wiederverwendungen','Bildersetzung und Undo','PNG-Einzel-/Sammelauswahl','Mobile Ansicht','Kompatibilität ohne neue JS-APIs','Menüs beim Verlassen schließen','PDF-Import: Anhängen, neuer Tab, Abbrechen und Undo/Redo'],errors},null,2));
 console.log('Browser checks passed');
}finally{await browser.close();}
