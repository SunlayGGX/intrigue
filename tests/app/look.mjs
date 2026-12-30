// Goes through every screen and takes its picture. Usage: node tests/app/look.mjs editor|reader [dark]
import { open, step, end } from './open.mjs';

const part = process.argv[2] ?? 'editor', dark = process.argv.includes('dark') ? 'dark ' : '', a = await open({ role: 'server', settings: { server: { port: 4791 + (part === 'editor' ? 0 : 1) + (dark ? 2 : 0), adapter: '', every: 5 } } }), { page, shot } = a;
await step('welcome', async () => { await a.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.unmaximize(); w.setContentSize(1600, 960); }); await page.fill('.welcome input', 'Ana'); if (dark) await page.click('button:has-text("Dark")'); await shot(`${dark}01 welcome`); });
await step('example on the map', async () => { await page.click('text=Open an example'); await page.waitForSelector('.card', { timeout: 60e3 }); await page.waitForTimeout(1500); await shot(`${dark}02 map`); });
if (part === 'editor') await step('a scene picked on the map', async () => { await page.click('.card:has-text("Pylon nine")'); await shot(`${dark}03 map scene`); await page.click('[aria-label="See everything"]'); await shot(`${dark}04 map far`); });
if (part === 'editor') await step('rhythm', async () => { await page.click('.views >> text=Rhythm'); await shot(`${dark}05 rhythm`); });
if (part === 'editor') await step('page', async () => { await page.click('.outline >> text=The empty station'); await page.click('.views >> text=Page'); await page.waitForTimeout(600); await shot(`${dark}06 page`); await page.click('.tabs >> text=Notes'); await page.evaluate(() => document.querySelector('.page-scroll').scrollTo(0, 700)); await shot(`${dark}07 page text`); await page.click('.tabs >> text=Comments'); await page.evaluate(() => document.querySelector('.page-scroll').scrollTo(0, 1500)); await shot(`${dark}08 page board`); });
if (part === 'editor') await step('board', async () => { await page.click('.block [aria-label="Open the board"]'); await page.waitForTimeout(500); await shot(`${dark}09 board`); await page.keyboard.press('Escape'); });
if (part === 'editor') await step('section and story pages', async () => { await page.click('.outline >> text=First ascent'); await shot(`${dark}10 section`); await page.click('.row.story'); await shot(`${dark}11 story`); });
if (part === 'editor') await step('search', async () => { await page.keyboard.press('Control+k'); await page.fill('.search input', 'brake'); await shot(`${dark}12 search`); await page.keyboard.press('Escape'); });
if (part === 'editor') await step('settings', async () => { await page.click('.bar [aria-label="Settings"]'); await shot(`${dark}13 settings`); await page.keyboard.press('Escape'); });
if (part === 'editor') await step('tentpoles', async () => { await page.click('.views >> text=Rhythm'); await page.click('text=Edit the tentpoles'); await shot(`${dark}14 tentpoles`); await page.keyboard.press('Escape'); });
if (part === 'reader') await step('reader', async () => {
  await page.click('.read-it'); await page.waitForTimeout(900); await shot(`${dark}15 reader start`); await page.click('.modes button:has-text("whole story")'); await page.waitForTimeout(1200);
  for (let i = 0; i < 40 && !(await page.$('.read.ask')); i++) { if (i < 4) await shot(`${dark}16 reader ${i}`); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); }
  await shot(`${dark}17 reader choice`); await page.keyboard.press('1'); for (let i = 0; i < 40 && !(await page.$('.read .why')); i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); } await shot(`${dark}18 reader because`);
  for (let i = 0; i < 40 && !(await page.$('.read.ask')); i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); } await page.keyboard.press('2'); for (let i = 0; i < 40 && !(await page.$('.read.end')); i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); } await shot(`${dark}19 reader end`); await page.keyboard.press('Escape');
});
await step('no error in the window', async () => { if (a.errors.length) throw new Error(a.errors.join('\n')); });
await a.quit(); end();
