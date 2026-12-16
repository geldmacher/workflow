import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, realpathSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { executions } from './evidence.mjs';

export const models = {
  codex: { read: 'gpt-6.3-astra', write: 'gpt-6.2-sol' },
  cursor: { read: 'gemini-4-neon-high', write: 'grok-4.7-high' },
};
const bundled = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex';
const command = (bin, ...args) => execFileSync(bin, args, {
  encoding:'utf8', stdio:['ignore','pipe','pipe'], timeout:30000, maxBuffer:8*1024*1024,
}).trim();
const binary = name => realpathSync(command('which',name).split('\n')[0]);

export function preflight(pinnedVersion) {
  const codex = existsSync(bundled) ? bundled : binary('codex');
  // The host can advance its launcher symlink between two calls. Resolve the
  // original installed release from its version, never execute a path from a report.
  const pinned = /^\d{4}\.\d{2}\.\d{2}-[a-f0-9]+$/.test(pinnedVersion)
    ? join(homedir(),'.local/share/cursor-agent/versions',pinnedVersion,'cursor-agent') : null;
  const cursor = pinned && existsSync(pinned) ? realpathSync(pinned) : binary('agent');
  for (const [bin,args] of [[codex,['login','status']],[cursor,['status']]]) {
    const r = spawnSync(bin,args,{encoding:'utf8',timeout:30000});
    if (r.status!==0 || !/^(?:✓\s*)?Logged in/im.test(r.stdout+r.stderr)) throw Error('Login missing: '+bin);
  }
  const available = command(cursor,'--list-models').split('\n').map(line=>line.trim().split(' ')[0]);
  for (const id of Object.values(models.cursor)) if (!available.includes(id)) throw Error('Unavailable: ' + id);
  const live = JSON.parse(command(codex,'debug','models'));
  const catalog = live.models ?? live;
  for (const id of Object.values(models.codex)) {
    if (!catalog.some(m=>m.slug===id && m.supported_reasoning_levels.some(r=>r.effort==='high'))) throw Error('Unavailable: '+id+' high');
  }
  for (const [help, flags] of [[command(codex,'exec','--help'), ['--json','--ephemeral','--sandbox','--model']],
    [command(cursor,'--help'),['--workspace','--sandbox','--model','stream-json','--auto-review']]]) {
    for (const flag of flags) if (!help.includes(flag)) throw Error('Unsupported CLI flag: '+flag);
  }
  return { codex:{bin:codex,version:command(codex,'--version')}, cursor:{bin:cursor,version:command(cursor,'--version')}, models, node:process.version };
}

export function invocation(host, phase, cwd) {
  const read = ['plan','review','judge'].includes(phase);
  const model = models[host][read?'read':'write'];
  const args = host === 'codex'
    ? ['exec','--json','--ephemeral','--skip-git-repo-check','--cd',cwd,'--sandbox',read?'read-only':'workspace-write',
       '--model', model,'-c','model_reasoning_effort="high"','-c','plugins."geldmacher-workflow@geldmacher-marketplace".enabled=false','-']
    : ['--print','--output-format','stream-json','--workspace',cwd,'--trust','--sandbox','enabled','--model',model,
       ...(read?['--mode',phase==='plan'?'plan':'ask']:['--auto-review'])];
  return {args, model, effort:'high'};
}

const number = v => Number.isFinite(v) && v >= 0 ? v : null;
export function parseEvents(host, raw, expected) {
  const events = raw.split('\n').filter(Boolean).map(line=>{
    try { return JSON.parse(line); } catch { return {}; }
  });
  const result = events.findLast(e=>e.type==='result' || e.type==='turn.completed');
  const final = events.findLast(e=>e.type==='item.completed' && e.item?.type==='agent_message');
  const plan = events.findLast(e=>e.type==='tool_call' && e.subtype==='completed' &&
    e.tool_call?.createPlanToolCall?.result?.success)?.tool_call.createPlanToolCall.args.plan;
  const question = events.findLast(e=>e.type==='interaction_query' && e.subtype==='request' &&
    e.query_type==='askQuestionRequestQuery')?.query?.askQuestionRequestQuery?.args;
  const answer = host==='codex' ? final?.item.text : plan || result?.result || (question && JSON.stringify(question));
  const usage = result?.usage ?? {};
  const input = number(usage.input_tokens ?? usage.inputTokens);
  const output = number(usage.output_tokens ?? usage.outputTokens);
  const cached = number(usage.cached_input_tokens ?? usage.cache_read_input_tokens ?? usage.cacheReadTokens);
  const total = number(usage.total_tokens ?? usage.totalTokens) ??
    (input!==null && output!==null ? input+output+(host==='cursor'?(cached??0)+(number(usage.cache_write_tokens ?? usage.cacheWriteTokens)??0):0) : null);
  const metadata = events.filter(e=>['system','thread.started','turn.started','turn.completed','result'].includes(e.type));
  const supplied = metadata.map(e=>e.model ?? e.model_id).filter(v=>typeof v==='string');
  const efforts = metadata.map(e=>e.reasoning_effort ?? e.effort).filter(Boolean);
  // Grok Build reports a display name with a context window in its init event.
  const normalize = m=>m.toLowerCase().replace(/\s+\d+(?:\.\d+)?[km]\b/g,'').replace(/\s+/g,'-');
  const mismatch = supplied.some(m=>normalize(m)!==expected && normalize(m)!==expected.replace(/-high$/,'')) || efforts.some(e=>e!=='high');
  const tools = events.filter(e=>e.type==='item.completed' && /command_execution|file_change|tool_call|web_search/.test(e.item?.type)
    || e.type==='tool_call' && e.subtype==='started');
  const calls = tools.map(e=>e.item?.command ?? e.item?.changes ?? e.tool_call ?? e.item?.tool);
  const failed = !result || result.is_error || result.subtype==='error' || !answer?.trim() || mismatch ||
    events.some(e=>e.type==='turn.failed');
  return {
    answer:answer??'', failed:Boolean(failed), mismatch, supplied, efforts,
    confirmed:supplied.some(m=>normalize(m)===expected) && (host==='cursor'||efforts.includes('high')) && !mismatch,
    session:events.find(e=>e.thread_id || e.session_id)?.thread_id ?? events.find(e=>e.session_id)?.session_id ?? null,
    calls, executions:executions(events), input, output, cached, total, costUSD:number(result?.total_cost_usd ?? result?.cost_usd),
  };
}

// A reservation is durable before dispatch. A crash or rejected call consumes its one slot.
export async function invoke({host,phase,cwd,prompt,base,bin}) {
  const {args, model, effort} = invocation(host,phase,cwd);
  writeFileSync(base+'.request.json', JSON.stringify({cwd,phase,model,effort,args,prompt}), {flag:'wx',mode:0o600});
  const env = {...process.env, PWD:cwd};
  for (const key of ['OLDPWD','INIT_CWD','GIT_DIR','GIT_WORK_TREE','CODEX_THREAD_ID','CODEX_CI','CODEX_INTERNAL_ORIGINATOR_OVERRIDE']) delete env[key];
  const start = performance.now();
  const child = spawn(bin, host==='cursor'?[...args,prompt]:args, {
    cwd,env,stdio:['pipe','pipe','pipe'],timeout:600000,
  });
  let raw = '', stderr = '';
  child.stdout.on('data', chunk=>{ raw+=chunk; });
  child.stderr.on('data', chunk=>{ stderr+=chunk; });
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdin.on('error',()=>{});
  child.stdin.end(host==='codex'?prompt:undefined);
  child.on('error',e=>{stderr+=e.message;});
  const [status,signal] = await new Promise(resolve=>child.on('close',(...args)=>resolve(args)));
  const ms = Math.round(performance.now()-start);
  writeFileSync(base+'.events.jsonl',raw,{flag:'wx',mode:0o600});
  writeFileSync(base+'.stderr',stderr,{flag:'wx',mode:0o600});
  const parsed = parseEvents(host,raw,model);
  return {...parsed, model, effort, ms, status, signal, failed:parsed.failed||status!==0};
}
