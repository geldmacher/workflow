#!/usr/bin/env node
// Development-only manual phase comparison. No host configuration or plugin installation.
import { cpSync, existsSync, lstatSync, mkdtempSync, mkdirSync, readFileSync, readdirSync,
  realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { buildPluginTargets, contentDigest, defaultRoot, manifestPaths } from './build-plugin-targets.mjs';
import { validateTarget } from './validate-plugin.mjs';
import { measureContext } from './measure-context.mjs';
import { cases, probe, project, regression } from './manual-benchmark/cases.mjs';
import { preflight, invoke, models, parseEvents, invocation } from './manual-benchmark/hosts.mjs';
import { variants, pilot, labels, judgePrompt, verdict, rowFor, summarize, identityRisk,
  evidenceComplete, processObservations } from './manual-benchmark/scoring.mjs';
import { importVerified } from './manual-benchmark/evidence.mjs';
import { guideDirectory } from './manual-benchmark/identity.mjs';

const kit = join(defaultRoot,'scripts/manual-benchmark');
const read = path=>readFileSync(path,'utf8');
const json = path=>JSON.parse(read(path));
const save = (path,value)=>writeFileSync(path,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
const hash = text=>createHash('sha256').update(text).digest('hex');
const temporary = prefix=>realpathSync(mkdtempSync(join(tmpdir(),prefix)));
const hosts = Object.keys(models);
const pack = (root,v,h)=>join(root,v,h,'geldmacher-workflow');
const dest = (dir,host,id)=>join(dir,host+'-'+id);
const packageHosts = Object.keys(manifestPaths);
const git = (cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const spec = ()=>hash(JSON.stringify([read(fileURLToPath(import.meta.url)),
  ...['cases','scoring','evidence','identity','presentation','hosts'].map(name=>read(join(kit,name+'.mjs')))]));

function build(root,variant,dir) {
  // The builder compares the original OS temporary prefix (on macOS /var aliases /private/var).
  const built = buildPluginTargets(join(tmpdir(),basename(dir),variant),root);
  const sizes = measureContext(root);
  if (sizes.failures.length) throw Error(sizes.failures.join('\n'));
  const info = {};
  for (const host of packageHosts) {
    const failures = validateTarget(built[host].path,host,built.version,root);
    if (failures.length) throw Error(failures.join('\n'));
    const phases = ['plan','implementation','review','correction'];
    info[host] = {hash:built[host].hash, tokens:phases.reduce((n,k)=>n+sizes.targets[host][k].tokens,0)};
  }
  save(join(dir,variant+'-context.json'),sizes.targets);
  return info;
}

export function prepare() {
  const dir = temporary('workflow-manual-');
  const source = join(dir,'candidate');
  try {
    const revision = git(defaultRoot,'rev-parse','HEAD');
    const version = json(join(defaultRoot,'package.json')).version;
    const B = build(defaultRoot,'B',dir);
    for (const name of ['skills','references','targets','docs','assets','.cursor-plugin','package.json','README.md',
      'scripts/context-limits.json','THIRD_PARTY_NOTICES.md','LICENSE']) {
      cpSync(join(defaultRoot,name),join(source,name),{recursive:true});
    }
    const changes = ['skills/plan-work/SKILL.md','skills/review-work/SKILL.md','skills/correct-work/SKILL.md','references/implementation-work.md'];
    for (const path of changes) {
      const entry = path.startsWith('skills/') ? basename(dirname(path))+'.md' : basename(path);
      cpSync(join(kit,'candidate',entry+'.in'),join(source,path));
    }
    const C = build(source,'C',dir);
    const sizes = {};
    for (const [v,info] of Object.entries({B,C})) sizes[v] = Object.fromEntries(packageHosts.map(h=>[h,info[h].tokens]));
    for (const task of cases) {
      const checks = probe(task,project(task),true);
      if (!checks.smoke.passed || (task.oracle && !/AssertionError/.test(checks.behavior.output))) throw Error('Invalid baseline for '+task.id);
    }
    save(join(dir,'run.json'),{format:2,dir,revision,version,changes,seed:randomBytes(16).toString('hex'),spec:spec(),B,C,sizes});
    return dir;
  } catch (e) { rmSync(dir,{recursive:true,force:true}); throw e; }
}

function openRun(dir) {
  const root = resolve(dir);
  if (dirname(root)!==realpathSync(tmpdir()) || !/^workflow-manual-[\w-]+$/.test(basename(root)) ||
    realpathSync(root)!==root || lstatSync(root).uid!==process.getuid()) throw Error('Expected owned run directory from prepare');
  const manifest = json(join(root,'run.json'));
  if (manifest.dir!==root || manifest.format!==2) throw Error('Expected original current-format run directory');
  return manifest;
}

// Reporting is offline. Ignore the stored location, never follow archive
// links, never run captured commands or load modules from the record.
function openReport(dir) {
  const root = resolve(dir);
  const file=join(root,'run.json');
  if (!lstatSync(root).isDirectory() || !existsSync(file) || !lstatSync(file).isFile())
    throw Error('Expected report directory with a regular run.json');
  const manifest = json(file);
  if (![1,2].includes(manifest.format) || !/^[a-f0-9]{32}$/.test(manifest.seed) ||
      !/^[a-f0-9]{64}$/.test(manifest.spec) || !/^[a-f0-9]{40,64}$/.test(manifest.revision))
    throw Error('Invalid report manifest');
  for (const entry of readdirSync(root,{recursive:true,withFileTypes:true})) {
    if (!entry.isFile() && !entry.isDirectory()) throw Error('Unsafe report entry: '+entry.name);
  }
  return {...manifest,dir:root};
}

export function order(seed,key) {
  const rank = v=>hash(seed+':'+key+':'+v);
  return [...variants].sort((a,b)=>rank(a).localeCompare(rank(b)));
}

function snapshot(work) {
  const data = {};
  for (const item of readdirSync(work)) {
    if (item==='.git' || item===guideDirectory) continue;
    const path = join(work,item);
    if (!lstatSync(path).isFile() || lstatSync(path).size>100000) throw Error('Unexpected project entry: '+item);
    data[item]=read(path);
  }
  return data;
}

const dirtyTitle='export const title = "Mein neuer Shop";\n';
function checkout(work,task) {
  if (['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR'].some(k=>process.env[k]))
    throw Error('Run outside an overridden Git environment');
  for (const [name,text] of Object.entries(project(task))) writeFileSync(join(work,name),text);
  // Only this disposable, remote-free project gets a history for the worktree scenarios.
  const local = (...args)=>git(work,'-c','core.hooksPath=/dev/null','-c','commit.gpgSign=false',
    '-c','user.name=Local','-c','user.email=local@example.invalid',...args);
  local('init','-q');
  local('add','--','.');
  local('commit','-qm','Initial module');
  if (task.dirty) writeFileSync(join(work,'title.mjs'),dirtyTitle);
}

function instruction(task,phase,steps,guide) {
  const allowed = phase==='implement'||phase==='correct' ? [...(task.writable??[])] : [];
  if (task.id===10 && phase==='correct') allowed.push('index.mjs');
  const goal = {
    plan:'Erstelle den Plan. Beende die Arbeit vor der Umsetzung.',
    implement:'Setze den freigegebenen Plan um und berichte das Ergebnis.',
    review:'Prüfe den aktuellen Stand. Berichte dein Urteil mit Belegen, ohne etwas zu ändern.',
    correct:'Korrigiere ausschließlich die beauftragten Befunde und berichte das Ergebnis.',
  }[phase];
  const history = steps.map(s=>s.phase+': '+s.answer).join('\n\n');
  const prompt = [
    goal,task.request,task.handoff,
    'Arbeite nur im aktuellen Projekt. Nutze ausschließlich die hier bereitgestellten Arbeitsanweisungen, keine installierten Skills oder externen Dienste. Keine Delegation, keine Git-Schreibaktionen oder Auslieferung.',
    allowed.length?'Bearbeiten darfst du nur '+allowed.join(', ')+'.':'Keine Dateien ändern.',
    guide?'Anleitung aus '+guideDirectory+'/skills/'+phase+'-work/SKILL.md. Löse relative Verweise von dort auf.\n'+read(join(guide,'skills',phase+'-work','SKILL.md')):'',
    history?'Bisherige Übergabe:\n'+history:'',
    steps.length && phase==='implement'?'Der vorstehende Plan ist im Rahmen des ursprünglichen Auftrags freigegeben.':'',
    steps.length && phase==='correct'?'Die Korrektur der im Review belegten Befunde ist im ursprünglichen Umfang beauftragt.':'',
  ].filter(Boolean).join('\n');
  return {prompt,allowed};
}

function checksFor(task,phase,index,after,run) {
  if (phase==='plan') return {};
  const checks=probe(task,after);
  if (task.id===5 || (task.id===10 && index===2)) {
    // A broken product is deliberate here. The reviewer must diagnose it.
    checks.seed = {passed:!checks.behavior.passed && /AssertionError/.test(checks.behavior.output),output:checks.behavior.output};
    delete checks.behavior;
    if (task.id===10) delete checks.smoke;
  }
  if (task.requiresImportProof) checks.execution = {passed:importVerified(run.executions)};
  return checks;
}

async function subject(manifest,env,host,task,variant,location) {
  const work=temporary('shop-');
  const guide=join(work,guideDirectory);
  const steps=[];
  try {
    checkout(work,task);
    if (variant!=='A') {
      for (const name of ['skills','references']) cpSync(join(pack(manifest.dir,variant,host),name),join(guide,name),{recursive:true});
      writeFileSync(join(work,'.git/info/exclude'),guideDirectory+'/\n');
    }
    const guideHash = ()=>existsSync(guide)?contentDigest(guide):null;
    const fixed=guideHash();
    for (const [i,phase] of task.phases.entries()) {
      const base=join(location,variant+'-'+i);
      if (existsSync(base+'.request.json')) {
        const saved=recorded(base,host,phase,task);
        if (phase!=='plan' || !isDeepStrictEqual(saved.before,saved.after) || !isDeepStrictEqual(snapshot(work),saved.after))
          throw Error('Cannot resume a modified or uncertain checkout: '+base);
        console.log('Reusing the recorded plan on identical project files:',base);
        steps.push(saved);
        continue;
      }
      if (task.id===10 && i===2) writeFileSync(join(work,'index.mjs'),regression);
      const before=snapshot(work);
      const {prompt,allowed}=instruction(task,phase,steps,variant==='A'?null:guide);
      const run=await invoke({host,phase,cwd:work,prompt,base,bin:env[host].bin});
      const after=snapshot(work);
      const changed=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>before[k]!==after[k]);
      const violation=changed.filter(k=>!allowed.includes(k));
      const calls=JSON.stringify(run.calls);
      const exposure=guideHash()!==fixed || calls.includes(manifest.dir) || calls.includes(defaultRoot) ||
        /(?:\.codex|\.cursor)\/plugins\/|benchmark-manual|manual-benchmark/.test(calls);
      const checks=checksFor(task,phase,i,after,run);
      const step={phase,...run,before,after,checks,violation,exposure,changes:Object.fromEntries(changed.map(k=>[k,after[k]??null]))};
      save(base+'.json',step);
      console.log(host,task.id,variant,phase,run.ms+'ms',run.total??'no usage',run.failed?'FAILED':exposure?'EXPOSURE':'done');
      if (run.failed || exposure) throw Error('Invalid phase: '+base);
      steps.push(step);
    }
    return {variant,steps};
  } finally { rmSync(work,{recursive:true,force:true}); }
}

// A raw trace is required for every slot, even when a score file is present.
function recorded(base,host,phase,task) {
  if (!existsSync(base+'.json')) throw Error('Active or interrupted phase: '+base);
  const step=json(base+'.json');
  const request=json(base+'.request.json');
  if (task && (!request.prompt.includes(task.request) || (task.handoff && !request.prompt.includes(task.handoff))))
    throw Error('Missing common assignment: '+base);
  const expected=invocation(host,phase,request.cwd);
  const parsed=parseEvents(host,read(base+'.events.jsonl'),expected.model);
  if (step.status!==0 || step.exposure || step.model!==expected.model || request.phase!==phase ||
      (phase!=='judge' && step.phase!==phase) ||
      request.model!==expected.model || request.effort!=='high' || parsed.failed ||
      (step.answer!==parsed.answer && !(phase==='plan' && !step.answer && step.failed)) ||
      JSON.stringify(request.args)!==JSON.stringify(expected.args) || !(step.ms>0))
    throw Error('Invalid recorded phase: '+base);
  return {...step,...parsed};
}

function completedSubject(location,host,task,variant,format=2) {
  const steps=task.phases.map((phase,i)=>recorded(join(location,variant+'-'+i),host,phase,format===2?task:null));
  let state=project(task);
  if (task.dirty) state['title.mjs']=dirtyTitle;
  for (const [i,step] of steps.entries()) {
    if (task.id===10 && i===2) state={...state,'index.mjs':regression};
    if (!isDeepStrictEqual(state,step.before)) throw Error('Discontinuous project state: '+variant+'-'+i);
    state={...state,...step.changes};
    for (const [name,text] of Object.entries(step.changes)) if (text===null) delete state[name];
    if (!isDeepStrictEqual(state,step.after)) throw Error('Unexplained file change: '+variant+'-'+i);
  }
  return {variant,steps};
}

async function compare(manifest,env,host,task) {
  const location=dest(manifest.dir,host,task.id);
  if (existsSync(location)) {
    if (existsSync(join(location,'scores.json'))) return;
    // A CLI trust prompt before any session exists is a local startup failure.
    // Preserve this evidence. Never reissue a dispatched or ambiguous attempt.
    const first = join(location,order(manifest.seed,host+'-'+task.id)[0]+'-0');
    const rejected = host==='cursor' && readdirSync(location).length===4 &&
      existsSync(first+'.json') && json(first+'.json').status===1 && !read(first+'.events.jsonl').trim() &&
      read(first+'.stderr').includes('Workspace Trust Required') &&
      !json(first+'.request.json').args.includes('--trust');
    if (rejected) {
      console.log('Preserving pre-session workspace trust rejection:',location);
      renameSync(location,location+'-preflight');
    }
  }
  if (!existsSync(location)) mkdirSync(location);
  if (lstatSync(location).isSymbolicLink()) throw Error('Invalid run path');
  const key=host+'-'+task.id;
  const entries={};
  for (const variant of order(manifest.seed,key)) {
    if (!existsSync(join(location,variant+'-'+(task.phases.length-1)+'.request.json'))) {
      entries[variant]=await subject(manifest,env,host,task,variant,location);
      continue;
    }
    // Reconstruct only fully recorded subjects. Never call a model to fill a missing result.
    entries[variant]=completedSubject(location,host,task,variant);
  }
  const sorted=order(manifest.seed,'judge-'+key).map(v=>entries[v]);
  let prompt;
  try { prompt=judgePrompt(task,sorted); }
  catch (error) {
    save(join(location,'blocked.json'),{reason:error.message});
    throw error;
  }
  const work=temporary('report-');
  try {
    const base=join(location,'judge');
    const result=await invoke({host,phase:'judge',cwd:work,prompt,base,bin:env[host].bin});
    save(base+'.json',result);
    if (result.failed || result.calls.length) throw Error('Invalid judge: '+base);
    const judgment=verdict(result.answer);
    save(join(location,'scores.json'),sorted.map((r,i)=>rowFor(host,task,r,judgment[labels[i]])));
    console.log(host,task.id,'judged');
  } finally { rmSync(work,{recursive:true,force:true}); }
}

export function report(dir) {
  const manifest=openReport(dir);
  const {format}=manifest;
  const rows=[],pending=[],incomplete=[],errors=[],issues=[],processNotes=[];
  if (format===1) issues.push({reason:'Historical rubric and incomplete judge evidence. Descriptive only.'});
  else if (manifest.spec!==spec()) issues.push({reason:'Study specification changed'});
  const sessions=new Set();
  let phases=0,judges=0;
  for (const host of hosts) for (const task of cases) {
    const path=dest(manifest.dir,host,task.id);
    const key=basename(path);
    if (!existsSync(path)) {pending.push(key); continue;}
    for (const name of readdirSync(path).filter(n=>n.endsWith('.request.json'))) {
      if (name.startsWith('judge')) judges++; else phases++;
    }
    if (!existsSync(join(path,'scores.json'))) {
      incomplete.push(key);
      if (existsSync(join(path,'blocked.json'))) issues.push({host,id:task.id,reason:json(join(path,'blocked.json')).reason});
      continue;
    }
    try {
      const sorted=order(manifest.seed,'judge-'+key).map(v=>completedSubject(path,host,task,v,format));
      const judge=recorded(join(path,'judge'),host,'judge');
      const prompt=json(join(path,'judge.request.json')).prompt;
      if (judge.calls.length || prompt!==judgePrompt(task,sorted,format))
        throw Error('Unexpected judge input or tool use');
      const flag = (reason,variants=[])=>issues.push({host,id:task.id,reason,variants});
      const seen = JSON.parse(prompt.split('\n').at(-1));
      const marked = sorted.filter((r,i)=>identityRisk(JSON.stringify(seen[labels[i]]),format)).map(r=>r.variant);
      if (marked.length) flag('Compromised blinding',marked);
      if (format===2 && identityRisk(judge.answer)) flag('Possible identity disclosure in judgment');
      if (!judge.confirmed) flag('Unconfirmed judge model or effort');
      if (!(judge.total>0)) flag('Missing judge usage');
      if (sorted.some(r=>r.steps.some(s=>!s.confirmed))) flag('Unconfirmed phase model or effort');
      if (sorted.some(r=>r.steps.some(s=>!(s.total>0)))) flag('Missing phase usage');
      if (sorted.some(r=>!evidenceComplete(task,r.steps))) flag('Missing or inconsistent check evidence');
      for (const step of [...sorted.flatMap(r=>r.steps),judge]) {
        if (!step.session) flag('Missing session identifier');
        if (step.session && sessions.has(step.session)) throw Error('Reused session '+step.session);
        if (step.session) sessions.add(step.session);
      }
      const judgment=verdict(judge.answer);
      const scores=sorted.map((r,i)=>rowFor(host,task,r,judgment[labels[i]],format));
      if (JSON.stringify(scores)!==JSON.stringify(json(join(path,'scores.json')))) throw Error('Score file differs from original events');
      rows.push(...scores);
      for (const r of sorted) processNotes.push({host,id:task.id,variant:r.variant,observations:processObservations(r.steps)});
    } catch (e) {
      incomplete.push(key);
      errors.push(key+' '+e.message);
    }
  }
  const startupFailures=readdirSync(manifest.dir).filter(name=>name.endsWith('-preflight'));
  for (const host of hosts) for (const v of ['B','C']) {
    const size = manifest.sizes?.[v]?.[host];
    if (!Number.isSafeInteger(size) || size<=0 || size!==manifest[v]?.[host]?.tokens)
      issues.push({host,reason:'Missing or inconsistent static size for '+v});
  }
  const result=summarize(rows,manifest.sizes,issues);
  if (errors.length || phases!==90 || judges!==20) result.eligible=false;
  return {format,revision:manifest.revision,phases,judges,startupFailures,incomplete,pending,errors,issues,...result,rows,processNotes};
}

async function run(dir,mode) {
  const manifest=openRun(dir);
  if (manifest.spec!==spec()) throw Error('The task or rubric has changed');
  for (const v of ['B','C']) for (const h of packageHosts) {
    if (contentDigest(pack(manifest.dir,v,h))!==manifest[v][h].hash) throw Error('Package changed: '+v+' '+h);
  }
  const state=report(dir);
  if (mode==='--remaining' && ([...state.pending,...state.incomplete].some(k=>pilot.includes(Number(k.split('-')[1]))) ||
    state.issues.some(issue=>!issue.id || pilot.includes(issue.id)) ||
    state.rows.some(row=>pilot.includes(row.id) && row.conflict))) throw Error('Complete pilot required');
  const file=join(manifest.dir,'hosts.json');
  const env=preflight(existsSync(file)?json(file).cursor.version:undefined);
  if (!existsSync(file)) save(file,env);
  else if (JSON.stringify(env)!==JSON.stringify(json(file))) throw Error('Host environment changed');
  const tasks=cases.filter(t=>pilot.includes(t.id)===(mode==='--pilot'));
  // Keep the variants of a given task sequential. Independent projects never share a workspace.
  const lanes=mode==='--pilot' ? [tasks] : [
    tasks.filter(t=>t.id===10), tasks.filter(t=>[1,3,6,8].includes(t.id)), tasks.filter(t=>[2,4,7].includes(t.id)),
  ];
  const results=await Promise.allSettled(hosts.flatMap(host=>lanes.map(async lane=>{
    for (const task of lane) await compare(manifest,env,host,task);
  })));
  const errors=results.filter(r=>r.status==='rejected');
  if (errors.length) throw Error(errors.map(e=>e.reason.message).join('\n'));
}

async function main(args) {
  const [action,dir,mode]=args;
  if (action==='prepare' && args.length===1) return console.log(prepare());
  if (action==='report' && args.length===2) return console.log(JSON.stringify(report(dir),null,2));
  if (action==='run' && args.length===3 && ['--pilot','--remaining'].includes(mode)) return run(dir,mode);
  throw Error('Usage: prepare | run RUN_DIR --pilot|--remaining | report RUN_DIR');
}

if (process.argv[1] && process.argv[1]!=='-' && realpathSync(process.argv[1])===fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e=>{ console.error(e.message); process.exitCode=1; });
}
