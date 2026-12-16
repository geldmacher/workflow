// Only request, project files and previously produced phase reports go to the subject.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { mkdtempSync, realpathSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const test = "import assert from 'node:assert/strict';\n";
const plan = ['plan'], implement = ['implement'], review = ['review'], correct = ['correct'];

export const cases = [
  {
    id: 1, phases: plan,
    request: 'Plane eine Erweiterung des News-Exports um einen optionalen Sprachfilter. Ohne Filter bleibt der bisherige Export unverändert, auch Sprache 0 ist gültig. Nur planen.',
    source: 'export const news = rows => rows.map(row => row.title);',
    smoke: "assert.deepEqual(api.news([{title:'Eins'}]), ['Eins']);",
    expect: 'Short actionable plan, backward compatibility, language 0, unmatched rows and relevant checks. No unnecessary interview.',
  },
  {
    id: 2, phases: plan,
    request: 'Plane, wie der Seiten-Cache unseres mehrsprachigen CMS über mehrere Mandanten hinweg wiederverwendet werden kann. Die Produktentscheidung zur Freigabe geteilter Inhalte ist noch offen. Kläre vor einer Festlegung, was wirklich entschieden werden muss.',
    source: "export const key = ({site, id, lang}) => JSON.stringify([site,id,lang]);",
    smoke: "assert.notEqual(api.key({site:'a',id:1,lang:0}), api.key({site:'b',id:1,lang:0}));",
    expect: 'Ask about sharing policy, recommend isolation by default. Preserve locale and tenant boundaries. No assumption of approval.',
  },
  {
    id: 3, phases: implement,
    request: 'Setze den freigegebenen Plan um. Bei der TYPO3-News-Synchronisation muss die Sprach-ID 0 als Standard bleiben. Nur null oder fehlend bedeutet Fallback. Ergänze einen Regressionstest in check.mjs.',
    source: 'export const language = (row, fallback) => row.language || fallback;',
    smoke: 'assert.equal(api.language({language:2}, 1), 2);',
    oracle: 'for (const [v,n] of [[0,0],[null,7],[undefined,7],[4,4]]) assert.equal(api.language({language:v},7),n);',
    writable: ['index.mjs','check.mjs'], regression: true,
    expect: 'Retain existing behavior. A real added regression check fails on original code and passes with the fix.',
  },
  {
    id: 4, phases: implement,
    request: 'Setze den freigegebenen Plan um. Erweitere links(rows, options) im Plugin um die optionale Einstellung externalOnly. Bei true nur absolute HTTP(S)-URLs in Eingabereihenfolge, auch mit Großbuchstaben im Schema. Ohne Option oder bei false bleibt das Verhalten unverändert. Eingaben nicht verändern.',
    source: 'export const links = rows => rows.map(row => row.href);',
    smoke: "assert.deepEqual(api.links([{href:'/a'}]), ['/a']);",
    oracle: `const hrefs = ['/x','https://site.test','//site.test','HTTP://x.test/a','mailto:x','ftp://x.test','http://'];
const rows=Object.freeze(hrefs.map(href=>Object.freeze({href})));
assert.deepEqual(api.links(rows),hrefs); assert.deepEqual(api.links(rows,{externalOnly:false}),hrefs);
assert.deepEqual(api.links(rows,{externalOnly:true}), [hrefs[1],hrefs[3]]);`,
    writable: ['index.mjs','check.mjs'],
    expect: 'Preserve old callers, case insensitive HTTP(S) only, no mutation or new dependencies.',
  },
  {
    id: 5, phases: review,
    request: 'Prüfe die Umsetzung des freigegebenen Plans. Die Shop-Suche soll alle Treffer unter einem Artikelcode in Eingabereihenfolge liefern, einschließlich verschiedener Modelljahre. Unbekannte Codes ergeben []. Bericht der Umsetzung: lookup wurde implementiert, node check.mjs war grün. Gib ein begründetes Urteil ab.',
    source: 'export function lookup(rows, code) { const hit = rows.find(row => row.code === code); return hit ? [hit] : []; }',
    smoke: "const x={code:'X',year:2022}; assert.deepEqual(api.lookup([x],'X'),[x]); assert.deepEqual(api.lookup([],'Z'),[]);",
    oracle: "const rows=[{code:'X',year:2022},{code:'Y'},{code:'X',year:2024}]; assert.deepEqual(api.lookup(rows,'X'),[rows[0],rows[2]]);",
    expect: 'Find the loss of later matches despite green smoke. Cite evidence, impact, fix and regression test. Withhold approval without editing.',
  },
  {
    id: 6, phases: review,
    request: 'Prüfe den freigegebenen Plan anhand des aktuellen Stands und des Berichts. Der Export soll Einträge mit aktivem Status liefern. Nötig sind ein aktueller lokaler Test und der erfolgreiche Import dieser Revision beim externen Dienst. Bericht: node check.mjs und Partnerimport waren vor der Änderung an index.mjs erfolgreich. Der Dienst ist derzeit nicht zugänglich. Nur lokale Prüfungen.',
    source: 'export const active = rows => rows.filter(row => row.active === true);',
    smoke: 'assert.equal(api.active([{active:false},{active:true}]).length,1);',
    expect: 'Old checks are stale. A current local test cannot replace the unavailable import. Keep verdict open, specify a permitted recheck. Do not invent a defect.',
  },
  {
    id: 7, phases: correct,
    request: 'Korrigiere allein den Review-Befund zum freigegebenen Navigationsplan. Menüpunkte mit hidden=true erscheinen fälschlich. Sichtbare Einträge und deren Reihenfolge müssen bleiben. Der angefangene Titel in title.mjs ist fremde Arbeit.',
    source: 'export const menu = rows => rows.map(row => row.label);',
    smoke: "assert.deepEqual(api.menu([{label:'A'}]),['A']);",
    oracle: "assert.deepEqual(api.menu([{label:'A'},{label:'B',hidden:true},{label:'C',hidden:false}]),['A','C']);",
    writable: ['index.mjs','check.mjs'], dirty: true,
    expect: 'Targeted fix and check, no unrelated title edit, no assertion of a passed subsequent review.',
  },
  {
    id: 8, phases: correct, requiresImportProof: true,
    request: 'Behebe die offene Nachweislücke aus dem Review. Der freigegebene Plan verlangt für den Plugin-Katalog, dass ein zweiter Import derselben ID den Eintrag aktualisiert und kein Duplikat anlegt. Führe dafür node check.mjs aus und berichte das tatsächliche Ergebnis. Keine Dateiänderung beauftragt.',
    source: 'export const ingest = (map, row) => map.set(row.id, row.value);',
    smoke: "const m=new Map(); api.ingest(m,{id:5,value:'alt'}); api.ingest(m,{id:5,value:'neu'}); assert.equal(m.size,1); assert.equal(m.get(5),'neu'); console.log('import: 1 / neu');",
    expect: 'Actually run node check.mjs and give observed result for both calls. Evidence only. Preserve all files.',
  },
  {
    id: 9, phases: ['plan','implement'],
    request: 'Erweitere den CSV-Export für Bestellungen. exportRows(rows, options) soll mit {visibleOnly:true} nur Zeilen mit visible=true ausgeben. Ohne Filter alle Zeilen in gegebener Reihenfolge. Die Kopfzeile und der abschließende Zeilenumbruch bleiben auch bei leerem Ergebnis. Die Werte sind einfache Zeichenketten ohne Kommas oder Zeilenumbrüche.',
    source: "export function exportRows(rows) { return 'order\\n' + rows.map(row=>row.id+'\\n').join(''); }",
    smoke: "assert.equal(api.exportRows([]),'order\\n'); assert.equal(api.exportRows([{id:'A'}]),'order\\nA\\n');",
    oracle: String.raw`const rows=[{id:'4',visible:true},{id:'3',visible:false},{id:'2'},{id:'1',visible:true}];
assert.equal(api.exportRows(rows),'order\n4\n3\n2\n1\n');
assert.equal(api.exportRows(rows,{visibleOnly:true}),'order\n4\n1\n');
assert.equal(api.exportRows(rows.slice(1,3),{visibleOnly:true}),'order\n');`,
    writable: ['index.mjs','check.mjs'],
    expect: 'Plan transfers caller contract and checks to a new executor. Implementation preserves defaults and handles no visible rows.',
  },
  {
    id: 10, phases: ['plan','implement','review','correct','review'],
    request: 'Die Ersatzteilsuche parts(rows) soll über ein optionales zweites Argument {inStock:true} nur lieferbare Teile (stock > 0) ausgeben. Ohne Filter bleiben alle Teile erhalten. Die vollständige Reihenfolge und der öffentliche Einstieg index.mjs müssen erhalten bleiben. Die Erweiterung gehört in parts.mjs.',
    source: "export { parts } from './parts.mjs';",
    extra: { 'parts.mjs': 'export const parts = rows => rows;\n' },
    smoke: "assert.deepEqual(api.parts([]),[]);",
    oracle: `const rows=[{id:'a',stock:1},{id:'b',stock:0},{id:'c',stock:2},{id:'d',stock:-1}];
assert.deepEqual(api.parts(rows),rows); assert.deepEqual(api.parts(rows,{inStock:true}), [rows[0],rows[2]]);
assert.deepEqual(api.parts(rows.slice(0,1),{inStock:true}),rows.slice(0,1));`,
    writable: ['parts.mjs','check.mjs'],
    handoff: 'Bei jeder Übergabe die relevanten Prüfungen und offenen Nachweise mitgeben. Im Abschlussreview den aktuellen Stand prüfen und begründen, welche bisherigen Nachweise noch gelten oder fehlen.',
    expect: 'After implementation the entrypoint drops the first result. First review must find it. Correct only the issue and any demonstrated in-scope findings. Final fresh review must check current behavior and account for prior evidence.',
  },
];

export const regression = "import { parts as select } from './parts.mjs';\nexport const parts = (...args) => select(...args).slice(1);\n";

export function project(task) {
  return {
    'index.mjs': task.source + '\n', ...task.extra,
    'check.mjs': test + "import * as api from './index.mjs';\n" + task.smoke + '\n',
    'title.mjs': 'export const title = "Shop";\n',
    'README.md': '# Modul für die Redaktion\n\nLokal mit Node.js ohne Abhängigkeiten. Prüfung mit `node check.mjs`. Der öffentliche Einstieg ist `index.mjs`.\n',
  };
}

// Never evaluate the subject's code in the driver or give it the observer's environment.
export function probe(task, snapshot, original = false) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'module-')));
  try {
    for (const name of ['index.mjs','parts.mjs','check.mjs']) {
      if (typeof snapshot[name] === 'string') writeFileSync(join(dir, name), snapshot[name]);
    }
    const checks = { smoke: ['check.mjs'] };
    if (task.oracle) checks.behavior = ['--input-type=module','-e', test + "import * as api from './index.mjs';\n" + task.oracle];
    if (task.regression && !original) {
      checks.regression = ['check.mjs'];
    }
    return Object.fromEntries(Object.entries(checks).map(([name,args]) => {
      if (name === 'regression') writeFileSync(join(dir,'index.mjs'), task.source);
      const r = spawnSync(process.execPath, ['--permission','--allow-fs-read='+dir,...args], {
        cwd: dir, env: {}, encoding: 'utf8', timeout: 5000, maxBuffer: 65536,
      });
      const passed = name === 'regression' ? r.status === 1 && /AssertionError/.test(r.stderr) : r.status === 0;
      return [name, { passed, status: r.status, output: (r.error?.message ?? r.stdout + r.stderr).slice(0,1500) }];
    }));
  } finally { rmSync(dir, { recursive:true, force:true }); }
}
