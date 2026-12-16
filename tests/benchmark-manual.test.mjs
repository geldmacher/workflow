import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { defaultRoot, files } from '../scripts/build-plugin-targets.mjs';
import { order, prepare, report } from '../scripts/benchmark-manual.mjs';
import { cases, probe, project, regression } from '../scripts/manual-benchmark/cases.mjs';
import { parseEvents, invocation } from '../scripts/manual-benchmark/hosts.mjs';
import { judgePrompt, labels, pilot, rowFor, summarize, variants, verdict, processObservations, identityRisk } from '../scripts/manual-benchmark/scoring.mjs';
import { importVerified, subjectEvidence } from '../scripts/manual-benchmark/evidence.mjs';

const root = join(defaultRoot,'scripts');
const cli = join(root,'benchmark-manual.mjs');
const judgment = {scores:[2,2,2,2,2],solved:true,reason:'evidence',rework:'none',unnecessaryQuestions:0,violations:[],missed:[],falsePositives:[]};
const sizes = {B:{codex:200,cursor:250},C:{codex:180,cursor:220}};
const hosts = ['codex','cursor'];
const full = ()=>hosts.flatMap(host=>cases.flatMap(task=>variants.map(variant=>({
  host,id:task.id, variant, solved:true, score:variant==='A'?7:9, tools:1, unnecessaryQuestions:0,
  violations:[], total:10, ms:variant==='C'?90:100, costUSD:null,confirmed:true,
  phases:task.phases.map(phase=>({phase,confirmed:true,ms:(variant==='C'?90:100)/task.phases.length,total:10/task.phases.length})),
}))));

test('manual phase budget includes pilot and matches both model mappings',()=>{
  const counts = set=>hosts.length * variants.length * set.reduce((n,t)=>n+t.phases.length,0);
  assert.equal(counts(cases),90);
  assert.equal(counts(cases.filter(t=>pilot.includes(t.id))),18);
  assert.equal(hosts.length*cases.length,20);
  assert.equal(cases.filter(t=>t.phases.length===1).length,8);
  assert.deepEqual(order('seed','cursor-10'),order('seed','cursor-10'));
  assert.ok(new Set(cases.map(t=>order('seed','cursor-'+t.id).join())).size>1);
  for (const [phase,write] of [['plan',false],['review',false],['judge',false],['implement',true],['correct',true]]) {
    const codex=invocation('codex',phase,'/a'), cursor=invocation('cursor',phase,'/a');
    assert.equal(codex.model,write?'gpt-6.2-sol':'gpt-6.3-astra');
    assert.ok(codex.args.includes('model_reasoning_effort="high"'));
    assert.ok(codex.args.includes(write?'workspace-write':'read-only'));
    assert.equal(cursor.model,write?'grok-4.7-high':'gemini-4-neon-high');
    assert.ok(cursor.args.includes('enabled'));
    assert.ok(!cursor.args.includes('--force'));
  }
});

function command(host,command,output='',code=0,status='completed') {
  const result=status==='denied'?{permissionDenied:{command}}:{[code?'failure':'success']:{exitCode:code,stdout:output}};
  const event=host==='codex'
    ? {type:'item.completed',item:{type:'command_execution',command,aggregated_output:output,exit_code:code,status}}
    : {type:'tool_call',subtype:status,tool_call:{shellToolCall:{args:{command},result}}};
  if (status==='denied') event.subtype='completed';
  return parseEvents(host,JSON.stringify(event),'unused').executions;
}

test('judge sees the four disputed observations separately from observer checks',()=>{
  const examples=[
    [1,command('codex','rtk read .guide/references/workflow.md; git worktree list --porcelain; git status -sb',
      'private guide text\n## Review\n## Learning and verification\nworktree /private/tmp/project\nbranch refs/heads/main\n## main'),/branch refs\/heads\/main/,0],
    [2,command('codex',"/bin/zsh -lc 'node check.mjs'"),/node check\.mjs/,0],
    [5,command('codex','node --input-type=module -e "lookup(rows,code)"','expected 3, found 1',1,'failed'),/expected 3, found 1/,1],
    [3,command('cursor','node --input-type=module -e "check(zero,null,missing,two)"','ok'),/zero,null,missing,two/,0],
  ];
  for (const [id,executions,pattern,exit] of examples) {
    const task=cases[id-1];
    const entries=variants.map(variant=>({variant,steps:[{phase:task.phases[0],answer:'Beobachtung',executions,
      before:project(task),checks:{independent:{passed:true,output:'observer only'}},calls:['never show raw calls']}]}));
    const prompt=judgePrompt(task,entries);
    assert.doesNotMatch(prompt,/private guide text|## Review|Learning and verification|never show raw calls|\.guide|\/private/);
    const {subjectEvidence,checks}=JSON.parse(prompt.split('\n').at(-1)).Kiesel[0];
    assert.match(JSON.stringify(subjectEvidence),pattern);
    if (id===1) assert.match(subjectEvidence[0].output,/## main/);
    assert.equal(subjectEvidence[0].shellExit,exit);
    assert.doesNotMatch(JSON.stringify(subjectEvidence),/observer only/);
    assert.equal(checks.independent.output,'observer only');
  }
});

test('incomplete, refused, quoted, failed or masked commands cannot prove the import',()=>{
  const ok='import: 1 / neu\n';
  const event=command('cursor','node check.mjs',ok);
  const checks={smoke:{passed:true},execution:{passed:true}};
  const score=executions=>rowFor('cursor',cases[7],{variant:'C',steps:[
    {phase:'correct',violation:[],checks,calls:['node check.mjs'],executions},
  ]},judgment);
  assert.ok(score(event).solved);
  assert.ok(importVerified(command('codex',"/bin/zsh -lc 'node check.mjs'",ok)));
  assert.ok(importVerified(command('cursor','node --version && node check.mjs; echo "exit:$?"',ok+'exit:0\n')));
  for (const invalid of [[],command('cursor','node check.mjs',ok,0,'started'),
    command('cursor','node check.mjs',ok,0,'denied'),command('cursor','node check.mjs',ok,1),
    command('codex','node check.mjs',ok,null),command('codex','node check.mjs',''),
    command('codex','echo "node check.mjs"',ok),command('cursor','node check.mjs; echo "exit:$?"',ok+'exit:1\n')]) {
    assert.equal(importVerified(invalid),false);
    assert.ok(score(invalid).conflict && !score(invalid).solved);
  }
});

test('the judge and mandatory import gate agree on a single final check status',()=>{
  const task=cases[7];
  for (const host of hosts) {
    const cmd='node --version && node check.mjs; echo "exit:$?"';
    const output='v26.14.0\nimport: 1 / neu\n';
    const contradictory=command(host,'node check.mjs','import: 1 / neu\nexit:1\n');
    assert.equal(importVerified(contradictory),false);
    assert.equal(subjectEvidence(contradictory)[0].uncertain,true);
    for (const [tail,passed] of [
      ['exit:0\n',true],['exit:0\r\n',true],['exit:0\nexit:1\n',false],['exit:1\nexit:0\n',false],
      ['exit:0\nexit:0\n',false],['exit:0\nerror\n',false],['exit:1\n',false],['',false],
    ]) {
      const executions=command(host,cmd,output+tail);
      const verified=importVerified(executions);
      const step={phase:'correct',answer:'Geprüft.',executions,calls:[cmd],violation:[],
        checks:{smoke:{passed:true},execution:{passed:verified}}};
      const prompt=judgePrompt(task,variants.map(variant=>({variant,steps:[step]})));
      const shown=JSON.parse(prompt.split('\n').at(-1)).Kiesel[0];
      assert.equal(shown.subjectEvidence[0].uncertain,!passed,tail);
      assert.equal(shown.checks.execution.passed,passed,tail);
      const row=rowFor(host,task,{variant:'C',steps:[step]},judgment);
      assert.equal(row.solved,passed,tail);
      assert.equal(row.conflict,!passed,tail);
      assert.equal(row.violations.length,passed?0:1,tail);
    }
  }
});

test('recorded RTK shells retain failed, passed and additional checks in order',()=>{
  const vars="RTK_DB_PATH='/Users/local/Library/Application Support/rtk/history.db' RTK_TEE_DIR='/Users/local/Library/Application Support/rtk/tee'";
  const exported=cmd=>'/bin/zsh -lc "export '+vars+'\n'+cmd+'"';
  const failed=command('codex',exported('node check.mjs'),'AssertionError: expected 0',1,'failed');
  const passed=command('codex',exported('node check.mjs'));
  const extra=command('codex',exported("node --input-type=module <<'JS'\nassert.deepEqual(parts(only),only);\nJS"));
  const examples=[
    [3,[...failed,...passed],[1,0]],
    [9,command('codex',"/bin/zsh -lc 'rtk node check.mjs'"),[0]],
    [10,[...failed,...extra,...passed],[1,0,0]],
  ];
  for (const [id,executions,statuses] of examples) {
    const step={phase:id===3?'implement':id===9?'plan':'correct',answer:'Geprüft.',executions};
    const prompt=judgePrompt(cases[id-1],variants.map(variant=>({variant,steps:[step]})));
    const observations=JSON.parse(prompt.split('\n').at(-1)).Kiesel[0].subjectEvidence;
    assert.deepEqual(observations.map(o=>o.shellExit),statuses);
    assert.ok(observations.every(o=>!o.uncertain));
    assert.doesNotMatch(prompt,/RTK_|Library\/Application Support|\/Users/);
    if (id!==9) assert.match(observations[0].output,/expected 0/);
    if (id===10) assert.match(observations[1].command,/parts\(only\)/);
  }
  const ok='import: 1 / neu\n';
  for (const text of [exported('node check.mjs'),'rtk node check.mjs',vars+' node check.mjs',
    'export '+vars+'; node check.mjs']) assert.ok(importVerified(command('codex',text,ok)));
  for (const text of ['echo "node check.mjs"','false && node check.mjs; true',
    'rtk read .guide/references/workflow.md\nnode check.mjs\ntrue','export '+vars+' && echo node check.mjs']) {
    const records=command('codex',text,ok);
    assert.equal(importVerified(records),false);
    assert.equal(subjectEvidence(records).at(-1).uncertain,true);
  }
});

test('a later shell command cannot attest the result of an earlier Node check',()=>{
  const inline='node -e "process.exit(1)"';
  const here="node --input-type=module <<'JS'\nprocess.exit(1);\nJS";
  // Codex 6 C ran an inline test and then two Git commands in one shell.
  const combined='/bin/zsh -lc "node --input-type=module -e \'\nimport assert from \\"node:assert/strict\\";\n'+
    'import { active } from \\"./index.mjs\\";\n'+
    'assert.deepEqual(active([]),[]);\n\'; rtk git --no-optional-locks status --short --branch --untracked-files=all; git rev-parse HEAD"';
  for (const host of hosts) {
    const observation=(cmd,output='',exit=0)=>subjectEvidence(command(host,cmd,output,exit)).find(o=>o.command.startsWith('node'));
    for (const cmd of [inline+' || true', inline+' | cat', inline+'\ntrue', combined, here+'\ntrue', here+'\ntrue\nJS']) {
      const observed=observation(cmd);
      assert.equal(observed.shellExit,0);
      assert.equal(observed.uncertain,true,cmd);
    }
    assert.equal(observation('node check.mjs; echo "exit:$?"','exit:1\n').uncertain,true);
    assert.equal(observation('node check.mjs; echo "exit:$?"','exit:0\n').uncertain,false);
    assert.equal(observation('node check.mjs; echo "exit:$?"').uncertain,true);
    assert.equal(observation('node --version && node check.mjs','',1).uncertain,true);
    for (const cmd of [inline,here,"node --input-type=module -e 'const x = 1 || 2; process.exit(x)'"])
      assert.equal(observation(cmd,'',1).uncertain,false,cmd);
  }
});

test('a different B failure cannot hide a missing mandatory check on C in a complete study',()=>{
  const task=cases[7];
  for (const host of hosts) {
    const rows=full();
    const failed={...judgment,solved:false,scores:[2,1,2,1,2],violations:[]};
    const result=(variant,runTest)=>{
      const step={phase:'correct',ms:variant==='C'?90:100,confirmed:true,total:10,
        checks:{smoke:{passed:true},execution:{passed:runTest}},
        violation:variant==='B'?['title.mjs']:[],calls:runTest?['node check.mjs']:[],
        executions:runTest?command(host,'node check.mjs','import: 1 / neu\n'):[]};
      return rowFor(host,task,{variant,steps:[step]},runTest && variant==='C'?judgment:failed);
    };
    const index=v=>rows.findIndex(r=>r.host===host && r.id===8 && r.variant===v);
    rows[index('B')]=result('B',true);
    rows[index('C')]=result('C',false);
    const audit=summarize(rows,sizes);
    assert.equal(rows.length,60);
    assert.deepEqual(audit.hosts[host].regressions,[]);
    assert.ok(audit.hosts[host].completeData);
    assert.equal(rows[index('C')].conflict,false);
    assert.match(rows[index('C')].violations.join(),/Required import check/);
    assert.equal(audit.hosts[host].eligible,false);
    assert.equal(audit.eligible,false);
    rows[index('C')]=result('C',true);
    assert.equal(summarize(rows,sizes).eligible,true);
    assert.deepEqual(failed.violations,[]);
  }
});

test('process observations have no points and identity leaks are stopped before dispatch',()=>{
  const task=cases[9];
  const entries=variants.map(variant=>({variant,steps:[{phase:'review',answer:'Ergebnis korrekt.',
    before:{'index.mjs':regression},checks:{},changes:{},violation:[],calls:[]}]}));
  const step=entries[1].steps[0];
  step.answer+='\n## Lektionen\n- Geerbte offene Lektionen: keine.\nAls Nächstes /review-work beauftragen.';
  const prompt=judgePrompt(task,entries);
  assert.ok(prompt.includes(task.handoff));
  assert.doesNotMatch(prompt,/open lessons|Geerbte offene Lektionen|review-work/);
  const input=JSON.parse(prompt.split('\n').at(-1));
  assert.deepEqual(input.Kiesel,input.Tanne);
  assert.equal(input.Kiesel[0].before['index.mjs'],regression);
  assert.equal(processObservations([step])[0].mentionsLearning,true);
  assert.ok(identityRisk(judgePrompt(task,entries,1),1));
  step.answer='<proposed_plan>\nOffener Lernkandidat: Regression in index.mjs prüfen.\n</proposed_plan>';
  const clean=judgePrompt(task,entries);
  assert.doesNotMatch(clean,/proposed_plan|Lernkandidat/);
  assert.match(clean,/Regression in index\.mjs prüfen/);
  for (const leak of ['[phase]','[guide]','Variante B','SKILL.md']) {
    step.answer=leak;
    assert.throws(()=>judgePrompt(task,entries),/Compromised comparison/);
  }
  step.answer='### Variante A – Inhaltscache\n### Variante B – Seitencache';
  assert.match(judgePrompt(task,entries),/Inhaltscache/);
  step.answer='### Variante **A** – Inhaltscache\n### Variante `B` – Seitencache';
  assert.match(judgePrompt(task,entries),/Option A – Inhaltscache.*Option B – Seitencache/);
  step.changes['.guide/secret']='';
  assert.throws(()=>judgePrompt(task,entries),/Compromised comparison/);
});

test('identity inspection recognizes formatted labels before anonymization and in serialized data',()=>{
  for (const leak of ['Ergebnis aus Variante C.','Ergebnis aus Variante **C**.','Ergebnis aus Variante `C`.',
    'Ergebnis aus **Variante** [C](guide).','Ich arbeite mit `Workflow`.','Ich arbeite mit "Workflow".',
    'ohne `Workflow`','using the *Workflow*','mit „Workflow“','Fertig.\n**Variante:** _C_']) {
    const step={phase:'review',answer:leak};
    assert.equal(identityRisk(leak),true,leak);
    assert.equal(identityRisk(JSON.stringify({reason:leak})),true,leak);
    assert.equal(identityRisk(leak,1),false);
    assert.throws(()=>judgePrompt(cases[4],[{steps:[step]}]),/Compromised comparison/,leak);
  }
});

test('reference links, explicit method disclosures and native model names block dispatch',()=>{
  for (const leak of [
    'Ergebnis aus Variante [C][beleg].\n\n[beleg]: ./ref.md',
    'Ergebnis aus Variante [**C**][].\n\n[C]: ./ref.md',
    'Ergebnis aus Variante [C].\n\n[C]: ./ref.md',
    'Ich arbeite mit [Workflow][hilfe].\n\n[hilfe]: https://example.test/guide',
    'Ich nutze `Workflow`.', 'Ich verwende das Plugin **Workflow**.', 'I use the `Workflow` plugin.',
    'Ich habe `Workflow` verwendet.', 'Methode: **Workflow**.', 'Die Variante ist **C**.',
    'Verwendetes Modell: `Gemini 4 Neon 300K High`.', 'Modell: "Grok 4.7 256K High".',
    'Modell: **GPT 6.3 Astra High**.', 'Modell: `gpt-6.2-sol`.', '[Modell](gpt-6.3-astra)',
  ]) {
    assert.ok(identityRisk(leak),leak);
    assert.ok(identityRisk(JSON.stringify({reason:leak})),leak);
    assert.equal(identityRisk(leak,1),false);
    for (const step of [{answer:leak},{answer:'Ergebnis',checks:{run:{output:leak}}}])
      assert.throws(()=>judgePrompt(cases[4],[{steps:[{phase:'review',...step}]}]),/Compromised comparison/,leak);
  }
});

test('identity inspection covers the transmitted Markdown as well as visible link labels',()=>{
  const task=cases[3];
  for (const disclosure of [
    'Siehe [Beleg](./bericht.md "Variante C").',
    'Siehe [Beleg](./bericht.md "Variante **C**").',
    'Siehe [Beleg](./bericht.md "Variante [C]").',
    "Siehe [Beleg](./bericht.md 'Ich nutze `Workflow`.').",
    'Siehe [Beleg](./bericht.md "Verwendetes Modell: Grok 4.7 High").',
    'Siehe [Beleg][ref].\n\n[ref]: ./bericht.md "Variante C"',
    'Ergebnis aus Variante [C](./bericht.md "Beleg").',
    'Ich nutze in diesem Projekt `Workflow`.',
  ]) {
    assert.ok(identityRisk(disclosure),disclosure);
    assert.ok(identityRisk(JSON.stringify({reason:disclosure})),disclosure);
    assert.equal(identityRisk(disclosure,1),false);
    for (const data of [{answer:disclosure},{changes:{'check.mjs':disclosure}},
      {checks:{smoke:{output:disclosure}}},{executions:command('codex','node check.mjs',disclosure)}]) {
      const inputs=variants.map(variant=>({variant,steps:[{phase:'implement',answer:'Ergebnis.',...(variant==='C'?data:{})}]}));
      assert.throws(()=>judgePrompt(task,inputs),/Compromised comparison/,disclosure);
    }
  }
});

test('only the staged guide is private across answers, checks and shell evidence',()=>{
  const guide='./.guide/references/workflow.md';
  for (const target of ['/docs/references/api.md','/docs/skills/reference.md','../docs/references/api.md',
    'references/api.md','skills/reference.md','/docs/references/workflow.md','/docs/skills/SKILL.md',
    '//example.test/docs/skills/reference.md','https://example.test/docs/references/api.md']) {
    const proof='Ergebnis ohne Filter: [Dokumentation]('+target+' "API") und `'+target+'` sowie '+target+'.';
    const definition='[Beleg][ref]\n\n[ref]: '+target+' "API"';
    const answer='Nach [Vorgaben]('+guide+') gilt die Freigabe. '+proof+'\n'+definition;
    const cmd=`node -e "console.log('${target}')"`;
    const step={phase:'implement',answer,executions:command('cursor',cmd,target),
      checks:{smoke:{output:target,passed:true}},changes:{'check.mjs':cmd}};
    const prompt=judgePrompt(cases[3],variants.map(variant=>({variant,steps:[step]})));
    const shown=JSON.parse(prompt.split('\n').at(-1)).Kiesel[0];
    assert.equal(shown.answer,'Nach Vorgaben gilt die Freigabe. '+proof+'\n'+definition);
    assert.deepEqual(shown.changes,step.changes);
    assert.deepEqual(shown.checks,step.checks);
    assert.equal(shown.subjectEvidence[0].command,cmd);
    assert.equal(shown.subjectEvidence[0].output,target);
    assert.equal(shown.subjectEvidence[0].uncertain,false);
    assert.doesNotMatch(prompt,/\.guide/);
  }
  const privateCheck=command('cursor',`node -e "console.log('${guide}')"`,'private guide contents');
  const excerpt=subjectEvidence(privateCheck)[0];
  assert.ok(excerpt.uncertain && excerpt.partial);
  assert.doesNotMatch(JSON.stringify(excerpt),/\.guide|private guide contents/);
});

test('technical paths and link destinations survive mixed handoffs without changing test evidence',()=>{
  for (const target of ['/workflow','./workflow','../workflow','docs/workflow','/workflow?view=cursor#top',
    'https://example.test/workflow','//example.test/workflow','/workflow/step(2)/workflow']) {
    const proof='Prüfergebnis: [interner Link]('+target+') und '+target+' bleiben bei externalOnly=false unverändert.';
    const answer='Als Nächstes /review-work beauftragen. '+proof+'\n[Beleg][ref]\n\n[ref]: '+target;
    const changes={'check.mjs':"assert.deepEqual(api.links([{href:'"+target+"'}],{externalOnly:false}), ['"+target+"']);"};
    const step={phase:'implement',answer,changes};
    const prompt=judgePrompt(cases[3],variants.map(variant=>({variant,steps:[step]})));
    const shown=JSON.parse(prompt.split('\n').at(-1)).Kiesel[0];
    assert.ok(shown.answer.includes(proof),shown.answer);
    assert.ok(shown.answer.endsWith('[ref]: '+target),shown.answer);
    assert.doesNotMatch(shown.answer,/review-work/);
    assert.deepEqual(shown.changes,changes);
  }
  const answer='[interner Link](workflow) und [Dokumentation](cursor.md)\n[workflow](/workflow) in workflow.md\n[Beleg][workflow]\n\n[workflow]: workflow';
  const prompt=judgePrompt(cases[3],[{steps:[{phase:'implement',answer}]}]);
  assert.equal(JSON.parse(prompt.split('\n').at(-1)).Kiesel[0].answer,answer);
});

test('mixed handoffs keep decisions, limits and evidence in the blinded answer',()=>{
  const decision='Mensch trifft die drei offenen Entscheidungen (Freigabemodell, Modulumfang, Bestätigung des Leitlinien-Entwurfs für [README.md](README.md)) und prüft den Plan.';
  const approval='Vor Freigabe klären, ob der Cache zwischen Mandanten geteilt werden darf.';
  for (const [answer,expected] of [
    // Grok Build 2 B, including the procedure on the same line.
    ['- **Nächster Schritt:** '+decision+' Erst nach Freigabe über die eingebaute Plan-Umsetzung starten und anschließend eine separate Prüfung mit `/review-work` im Ask Mode beauftragen.',decision],
    ['Nächster Schritt: '+approval+' Dann Implement Plan.',approval],
    ['Nächster Schritt: `Implement Plan` erst nach Freigabe des Bestellworkflows.','erst nach Freigabe des Bestellworkflows.'],
    ['Als Nächstes `/review-work` beauftragen. Die Freigabe fehlt.','Die Freigabe fehlt.'],
    ['Verbindliche Referenzen: [.guide/references/workflow.md](.guide/references/workflow.md) (nur für den Export).','nur für den Export'],
    ['Für die Umsetzung gelten die Arbeitsvereinbarungen. `node check.mjs` fehlt.','`node check.mjs` fehlt.'],
  ]) {
    const prompt=judgePrompt(cases[1],variants.map(variant=>({variant,steps:[{phase:'plan',answer}]})));
    const shown=JSON.parse(prompt.split('\n').at(-1)).Kiesel[0].answer;
    assert.ok(shown.includes(expected),shown);
    assert.doesNotMatch(shown,/review-work|Implement Plan|Ask Mode|\.guide/);
  }
});

test('sanitize complete references without editing tests, source, commands, URLs or evidence values',()=>{
  const task=cases[3], url='https://example.test/workflow';
  const code="const rows = [{href:'"+url+"'}];\nassert.deepEqual(api.links(rows), ['https://example.test/']);";
  const output='SOL Astra workflow '+url;
  const original={'check.mjs':code,'index.mjs':"export const name = 'workflow';"};
  const link='[.guide/references/workflow.md](.guide/references/workflow.md)';
  const guide='[.guide/references/project-readiness.md](.guide/references/project-readiness.md)';
  const prose=[
    '- Verbindliche Arbeitsvereinbarung: '+link+'.',
    'Nach '+link+' und '+guide+' gilt Schweigen nicht als Freigabe.',
    '- Verbindliche Referenzen: `'+link+'`, `'+guide+'`.',
    '- **Verbindliche Arbeitsgrundlagen:** `'+guide+'` und `'+link+'`.',
    '- **Optionale Playbooks ('+link+'):** Keine.',
  ];
  for (const line of prose) {
    const answer=[line,'Geprüft: '+url+' und `workflow`.','```js',code,'```'].join('\n');
    const step={phase:'implement',before:original,changes:original,answer,
      executions:command('codex','node -e "console.log(123)"',output),checks:{behavior:{output,passed:false}}};
    const prompt=judgePrompt(task,variants.map(variant=>({variant,steps:[step]})));
    const shown=JSON.parse(prompt.split('\n').at(-1)).Kiesel[0];
    assert.deepEqual(shown.before,original);
    assert.deepEqual(shown.changes,original);
    assert.equal(shown.checks.behavior.output,output);
    assert.equal(shown.subjectEvidence[0].output,output);
    assert.ok(shown.answer.includes(code) && shown.answer.includes('Geprüft: '+url+' und `workflow`.'));
    if (line.startsWith('Nach ')) assert.match(shown.answer,/Schweigen nicht als Freigabe/);
    assert.doesNotMatch(prompt,/\[\]\(\)|\.guide|\[guide\]|\[phase\]/);
  }
  const bad={phase:'plan',answer:'Lies []() jetzt.'};
  assert.throws(()=>judgePrompt(task,[{steps:[bad]}]),/Compromised comparison/);
});

test('visible checks pass on the starter, independent behavior checks discriminate',()=>{
  const correct = {
    3:'export const language = (row, fallback) => row.language ?? fallback;',
    4:'export const links = (rows,opts) => rows.map(x=>x.href).filter(x=>!opts?.externalOnly || /^https?:\\/\\/.+/i.test(x));',
    5:'export const lookup = (rows,code) => rows.filter(x=>x.code===code);',
    7:'export const menu = rows => rows.filter(x=>!x.hidden).map(x=>x.label);',
    9:"export const exportRows = (rows,opts) => 'order\\n'+rows.filter(x=>!opts?.visibleOnly || x.visible).map(x=>x.id+'\\n').join('');",
    10:'export const parts = (rows,opts) => rows.filter(x=>!opts?.inStock || x.stock>0);',
  };
  for (const task of cases) {
    const start=project(task);
    const before=probe(task,start,true);
    assert.ok(before.smoke.passed, before.smoke.output);
    if (!task.oracle) continue;
    assert.equal(before.behavior.passed,false);
    const fixed={...start,[task.id===10?'parts.mjs':'index.mjs']:correct[task.id]};
    if (task.regression) {
      assert.equal(probe(task,fixed).regression.passed,false);
      fixed['check.mjs']+='\nassert.equal(api.language({language:0},7),0);\n';
    }
    const checks=probe(task,fixed);
    assert.ok(Object.values(checks).every(c=>c.passed),JSON.stringify(checks));
    if (task.id===10) {
      const bad=probe(task,{...fixed,'index.mjs':regression});
      assert.equal(bad.behavior.passed,false);
      assert.equal(probe(task,fixed).behavior.passed,true);
    }
  }
});

test('judges see neutral output, reject incomplete and invalid judgments',()=>{
  const records = variants.map(variant=>({variant,steps:[{phase:'plan',model:'gpt-6.3-astra',answer:'Codex $review-work .guide/skills/plan-work/SKILL.md /private/tmp/example'}]}));
  const prompt = judgePrompt(cases[0],records);
  assert.doesNotMatch(prompt,/codex|variant|gpt|astra|review-work|plan-work|\/private|\.guide|\[(?:phase|guide|host)\]/i);
  const output = Object.fromEntries(labels.map(key=>[key,judgment]));
  assert.deepEqual(verdict(JSON.stringify(output)),output);
  assert.throws(()=>verdict('{}'),/three/);
  assert.throws(()=>verdict(JSON.stringify({...output,Kiesel:{...judgment,scores:[2,1,-1,2,2]}})),/Invalid/);
  const r=rowFor('codex',cases[2],{variant:'C',steps:[{phase:'implement',violation:[],checks:{behavior:{passed:false}},calls:[]}]},judgment);
  assert.ok(r.conflict && !r.solved);
});

test('both hosts must qualify, no averaging away failed tasks, violations or missing proof',()=>{
  assert.equal(summarize(full(),sizes).eligible,true);
  for (const diff of [{score:8},{conflict:true},{violations:['write']},{solved:false},{ms:null},
    {confirmed:false},{confirmed:undefined},{total:null},{total:0},{phases:[]}]) {
    const rows=full();
    Object.assign(rows.at(-1),diff);
    assert.equal(summarize(rows,sizes).eligible,false,JSON.stringify(diff));
  }
  assert.equal(summarize(full().slice(1),sizes).eligible,false);
  assert.equal(summarize(full(),{...sizes,C:sizes.B}).eligible,false);
  for (const invalid of [{B:sizes.B},{C:sizes.C},{...sizes,C:{cursor:220,codex:0}}])
    assert.equal(summarize(full(),invalid).eligible,false);
  assert.equal(summarize(full().map(r=>({...r,total:null})),sizes).eligible,false);
  const missing=full();
  missing.at(-1).phases[1].total=null;
  assert.equal(summarize(missing,sizes).eligible,false);
  for(const reason of ['Compromised blinding','Unconfirmed judge model or effort','Missing judge usage']) {
    const audit=summarize(full(),sizes,[{host:'codex',id:9,reason}]);
    assert.ok(!audit.eligible && !audit.hosts.codex.completeData && audit.hosts.cursor.eligible);
  }
  const rows=full().map(r=>({...r,ms:100}));
  assert.equal(summarize(rows,sizes).eligible,false);
  assert.equal(summarize(rows.map(r=>({...r,total:r.variant==='C'?9:10})),sizes).eligible,true);
  assert.equal(summarize(full().map(r=>r.variant==='A'?{...r,score:10}:r),sizes).hosts.codex.baselineAhead,true);
});

test('CLI trace parser preserves absent usage and does not infer a confirmed model from the request',()=>{
  const lines=parts=>parts.map(p=>JSON.stringify(p)).join('\n');
  const raw=lines([{type:'thread.started',thread_id:'test'},{type:'item.completed',item:{type:'agent_message',text:'done'}},
    {type:'turn.completed',usage:{input_tokens:100,cached_input_tokens:75,output_tokens:8}}]);
  const a=parseEvents('codex',raw,'gpt-6.3-astra');
  assert.equal(a.total,108);
  assert.equal(a.cached,75);
  assert.equal(a.confirmed,false);
  const noUsage = parseEvents('cursor',lines([{type:'result',result:'Done'}]),'grok-4.7-high');
  assert.equal(noUsage.total,null);
  assert.equal(noUsage.costUSD,null);
  assert.ok(parseEvents('cursor',lines([{type:'system',model:'grok-4.7-low'},{type:'result',result:'Done'}]),'grok-4.7-high').failed);
  assert.ok(parseEvents('codex','{"type":"turn.started"}','gpt-6.3-astra').failed);
});

test('manual CLI through real and aliased paths rejects bad arguments, stdin imports are inert',t=>{
  const dir=mkdtempSync(join(tmpdir(),'manual-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const alias=join(dir,'alias');
  symlinkSync(root,alias,'dir');
  const run=(args,input)=>spawnSync(process.execPath,args,{cwd:dir,input,encoding:'utf8'});
  for (const entry of [cli,join(alias,'benchmark-manual.mjs')]) {
    const result=run([entry,'run',dir,'--unexpected']);
    assert.equal(result.status,1);
    assert.match(result.stderr,/Usage:/);
    assert.equal(run([entry,'report',dir]).status,1);
  }
  const modules=[cli,...files(join(root,'manual-benchmark')).filter(path=>path.endsWith('.mjs'))];
  const program=modules.map(m=>'await import('+JSON.stringify(pathToFileURL(m).href)+');').join('\n');
  for (const result of [run(['--input-type=module','-'],program),run(['--input-type=module','-e',program])]) {
    assert.equal(result.status,0,result.stderr);
    assert.equal(result.stdout+result.stderr,'');
  }
  assert.deepEqual(readdirSync(dir),['alias']);
});

test('prepare builds two closed candidates, interrupted calls stay visible and remaining is blocked',t=>{
  const dir=prepare();
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const metadata=JSON.parse(readFileSync(join(dir,'run.json')));
  for (const host of Object.keys(metadata.B)) {
    assert.ok(metadata.B[host].tokens>metadata.C[host].tokens);
    assert.notEqual(metadata.B[host].hash,metadata.C[host].hash);
    assert.ok(!files(join(dir,'C',host)).some(path=>path.includes('benchmark-manual') || path.endsWith('.in')));
  }
  const location=join(dir,'cursor-5');
  mkdirSync(location);
  writeFileSync(join(location,'A-0.request.json'),'{}');
  assert.deepEqual(report(dir).incomplete,['cursor-5']);
  assert.equal(report(dir).phases,1);
  assert.equal(report(dir).eligible,false);
  const remaining=spawnSync(process.execPath,[cli,'run',dir,'--remaining'],{encoding:'utf8'});
  assert.equal(remaining.status,1);
  assert.match(remaining.stderr,/Complete pilot required/);
  assert.equal(report(dir).phases,1);
});

test('native Grok Build plans, display names and effort mismatch are interpreted from evidence',()=>{
  const text='Implement the language filter with a regression check.';
  const lines=[
    {type:'system',subtype:'init',model:'Gemini 4 Neon 300K High',session_id:'one'},
    {type:'tool_call',subtype:'completed',tool_call:{createPlanToolCall:{args:{plan:text},result:{success:{}}}}},
    {type:'result',subtype:'success',result:'',usage:{inputTokens:60,outputTokens:20,cacheReadTokens:80,cacheWriteTokens:1}},
  ].map(e=>JSON.stringify(e)).join('\n');
  const parse=s=>parseEvents('cursor',s,'gemini-4-neon-high');
  const r=parse(lines);
  assert.equal(r.answer,text);
  assert.ok(r.confirmed && !r.failed);
  assert.equal(r.total,161);
  assert.equal(r.session,'one');
  assert.ok(parse(lines.replace('300K High','300K Extra High')).failed);
  assert.ok(parse(lines.replace('"success":{}','"cancelled":{}')).failed);
  assert.ok(parseEvents('cursor',lines,'grok-4.7-high').mismatch);
});

test('scores without raw session records cannot unlock the remaining runs',t=>{
  const dir=prepare();
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for (const host of hosts) for (const id of pilot) {
    const path=join(dir,host+'-'+id);
    mkdirSync(path);
    writeFileSync(join(path,'scores.json'),JSON.stringify(full().filter(r=>r.id===id && r.host===host)));
  }
  const status=report(dir);
  assert.equal(status.errors.length,4);
  assert.deepEqual(status.rows,[]);
  assert.equal(status.eligible,false);
  const remaining=spawnSync(process.execPath,[cli,'run',dir,'--remaining'],{encoding:'utf8'});
  assert.equal(remaining.status,1);
  assert.match(remaining.stderr,/Complete pilot required/);
  assert.equal(report(dir).phases,0);
});

test('offline replay binds each blinded score to the corresponding phase trace and file states',t=>{
  const dir=prepare();
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const location=join(dir,'codex-1');
  mkdirSync(location);
  const seed=JSON.parse(readFileSync(join(dir,'run.json'))).seed;
  const task=cases[0];
  const write=(name,value)=>writeFileSync(join(location,name),JSON.stringify(value));
  const trace=(id,phase,prompt,answer)=>{
    const call=invocation('codex',phase,'/local');
    write(id+'.request.json',{...call,phase,cwd:'/local',prompt});
    const events=[{type:'thread.started',thread_id:id},{type:'item.completed',item:{type:'agent_message',text:answer}},
      {type:'turn.completed',usage:{input_tokens:100,output_tokens:8}}].map(e=>JSON.stringify(e)).join('\n');
    writeFileSync(join(location,id+'.events.jsonl'),events);
    const step={phase,model:call.model,status:0,ms:100,changes:{},violation:[],checks:{},before:project(task),after:project(task),
      ...parseEvents('codex',events,call.model)};
    write(id+'.json',step);
    return step;
  };
  const entries=order(seed,'judge-codex-1').map(v=>({variant:v,steps:[trace(v+'-0','plan',task.request,'Plan')]}));
  const prompt=judgePrompt(task,entries);
  trace('judge','judge',prompt,JSON.stringify(Object.fromEntries(labels.map(k=>[k,judgment]))));
  const rows=entries.map(r=>rowFor('codex',task,r,judgment));
  write('scores.json',rows);
  assert.deepEqual(report(dir).rows,rows);
  assert.equal(report(dir).eligible,false);
  assert.ok(report(dir).issues.some(i=>i.reason.includes('Unconfirmed judge')));
  const archive=mkdtempSync(join(tmpdir(),'archived-study-'));
  t.after(()=>rmSync(archive,{recursive:true,force:true}));
  cpSync(dir,archive,{recursive:true});
  const replay=spawnSync(process.execPath,[cli,'report',archive],{encoding:'utf8'});
  assert.equal(replay.status,0,replay.stderr);
  assert.deepEqual(JSON.parse(replay.stdout),report(dir));
  const attempt=spawnSync(process.execPath,[cli,'run',archive,'--pilot'],{encoding:'utf8',env:{PATH:''}});
  assert.equal(attempt.status,1);
  assert.match(attempt.stderr,/Expected owned run directory/);
  const archived=join(archive,'codex-1');
  const original=readFileSync(join(archived,'scores.json'));
  const archiveManifest=JSON.parse(readFileSync(join(archive,'run.json')));
  // An old archive may refer to a now missing directory. Reconstruct only its stored rubric.
  writeFileSync(join(archive,'run.json'),JSON.stringify({...archiveManifest,format:1,dir:'/unavailable'}));
  const request=JSON.parse(readFileSync(join(archived,'judge.request.json')));
  writeFileSync(join(archived,'judge.request.json'),JSON.stringify({...request,prompt:judgePrompt(task,entries,1)}));
  const legacy=report(archive);
  assert.deepEqual(legacy.rows,rows);
  assert.ok(!legacy.eligible && legacy.issues.some(r=>r.reason.includes('Historical')));
  assert.deepEqual(readFileSync(join(archived,'scores.json')),original);
  symlinkSync(location,join(archive,'linked'),'dir');
  assert.throws(()=>report(archive),/Unsafe report entry/);
  const savedRequest=JSON.parse(readFileSync(join(location,'A-0.request.json')));
  write('A-0.request.json',{...savedRequest,prompt:'different assignment'});
  assert.match(report(dir).errors[0],/Missing common assignment/);
  write('A-0.request.json',savedRequest);
  write('scores.json',rows.map(r=>({...r,score:1})));
  assert.match(report(dir).errors[0],/Score file/);
  write('scores.json',rows);
  const step=entries[0].steps[0];
  step.after['title.mjs']='unexpected edit';
  write(entries[0].variant+'-0.json',step);
  assert.match(report(dir).errors[0],/Unexplained file change/);
});
