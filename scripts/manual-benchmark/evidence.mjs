import { containsGuideReference } from './identity.mjs';

// Only completed shell events can attest execution. Never pass an entire trace,
// a tool's internal context, or the contents of a guide to a judge.
export function executions(events) {
  const records = [];
  for (const e of events) {
    if (e.type==='item.completed' && e.item?.type==='command_execution') {
      const {command,exit_code,status,aggregated_output} = e.item;
      records.push({command,exitCode:exit_code??null,status:status??'unknown',output:aggregated_output??''});
    }
    if (e.type!=='tool_call' || e.subtype!=='completed') continue;
    const shell = e.tool_call?.shellToolCall;
    if (!shell) continue;
    const result = shell.result??{};
    const done = result.success??result.failure;
    const status = result.permissionDenied ? 'denied' : result.isBackground ? 'background' :
      result.success && !done.signal ? 'completed' : 'failed';
    records.push({command:shell.args?.command??done?.command,exitCode:done?.exitCode??null,status,
      output:done?.interleavedOutput || [done?.stdout,done?.stderr].filter(Boolean).join('\n')});
  }
  return records;
}

// Only unwrap literal tracking assignments, never evaluate shell text.
// Each export must end before the command. An inline assignment must be
// followed by whitespace, so a quoted or conditional command stays opaque.
const tracking = /^RTK_(?:DB_PATH|TEE_DIR)=(?:'[^'\r\n]*'|"[^"$\x60\\\r\n]*"|[\w./-]+)(?=[ \t;\r\n]|$)/;
function commandText(command) {
  let text = (command??'').trim()
    .replace(/^(?:\/[\w.-]+)*\/(?:zsh|bash|sh) -[lc]+ (['"])([\s\S]*)\1$/,'$2').trim();
  while (text) {
    const body = text.replace(/^export[ \t]+/,'');
    let tail = body;
    while (tracking.test(tail)) tail=tail.replace(tracking,'').replace(/^[ \t]+/,'');
    if (tail===body) break;
    if (body!==text) {
      if (!/^(?:;|\r?\n)/.test(tail)) break;
      tail=tail.slice(1).trimStart();
    } else if (/^[;\r\n]/.test(tail)) break;
    text=tail;
  }
  return text.replace(/^rtk[ \t]+(?=node\b)/,'');
}

const check = /^(?<version>node (?:--version|-v)\s*&&\s*)?node[ \t]+(?:\.\/)?check\.mjs[ \t]*(?<echo>;\s*echo\s+"exit:\$\?")?$/;

// The optional echo replaces the shell status. Both the judge excerpt and
// the import gate require exactly one status line, at the end of the output.
function checkExitKnown(match,shellExit,output) {
  const lines=output.trimEnd().split(/\r?\n/);
  const firstStatus=lines.findIndex(line=>/^\s*exit\s*:/i.test(line));
  if (match.groups.echo) return shellExit===0 && firstStatus===lines.length-1 && lines.at(-1)==='exit:0';
  // A failed version probe before && can prevent the check from running.
  return firstStatus===-1 && (shellExit===0 || !match.groups.version);
}

// This fixture has a unique, deterministic success line. Only allow the
// check itself and known wrappers. A later successful echo can mask failure.
export function importVerified(records) {
  return records?.some(({command,status,exitCode,output})=>{
    const match = check.exec(commandText(command));
    return match && status==='completed' && exitCode===0 &&
      /^import: 1 \/ neu\r?$/m.test(output) && checkExitKnown(match,exitCode,output);
  })??false;
}

// Shell exit codes apply to the whole command, including compound commands.
// Extract Git observations separately when a shell also read instructions.
export function subjectEvidence(records=[]) {
  const observations = [];
  for (const {command,status,exitCode,output} of records) {
    const text = commandText(command);
    const git = [...text.matchAll(/(?:^|[;&|]\s*)(?:rtk\s+)?git\s+(?:--no-optional-locks\s+)?(status|worktree list)\b/g)];
    if (git.length) {
      const commands=git.map(m=>m[1]);
      // Git's branch prefix is also a Markdown heading. In mixed output
      // accept only known fixture branches and porcelain file records.
      const lines = output.split('\n').filter(line=>
        (commands.includes('status') && /^(?:## (?:main|master)|[ MADRCU?]{2} [\w./-]+)$/.test(line)) ||
        (commands.includes('worktree list') && /^(?:worktree \/.*|HEAD [a-f0-9]{40,64}|branch refs\/heads\/\S+)$/.test(line)));
      observations.push({command:commands.map(name=>'git '+name).join('; '),status,shellExit:exitCode,
        output:lines.join('\n').slice(0,800)});
    }
    const node = nodeObservation(text,status,exitCode,output);
    if (node) observations.push(node);
  }
  return observations;
}

// Match the complete invocation. Operators inside a quoted script are data,
// but a pipeline, fallback or another command after it can mask a failure.
function nodeExitKnown(text,status,shellExit,output) {
  if (!Number.isInteger(shellExit)) return false;
  if (status!=='completed' && (status!=='failed' || shellExit===0)) return false;
  const fixture=check.exec(text);
  if (fixture) return checkExitKnown(fixture,shellExit,output);
  if (/^node (?:--version|-v)$/.test(text)) return true;
  const script=/^node[ \t]+(?:--input-type(?:=|[ \t]+)(?:module|commonjs)[ \t]+)?/.exec(text);
  if (!script) return false;
  const args=text.slice(script[0].length);
  if (/^-e[ \t]+(?:'[^']*'|"(?:[^"\\$\x60]|\\.)*")$/.test(args)) return true;
  const [header,...body]=args.split(/\r?\n/);
  const here=/^<<[ \t]*(['"])(\w+)\1$/.exec(header);
  return !!here && body.length>0 && body.indexOf(here[2])===body.length-1;
}

function nodeObservation(text,status,shellExit,output) {
  // A mention alone is not proof. For a mixed command expose only the
  // Node excerpt and flag that the shell exit cannot attest this step.
  if (!/\bnode\s+(?:--version|-v\b|--input-type|-e\b|(?:\.\/)?check\.mjs)/.test(text)) return null;
  const start = text.match(/(?:^|&&|;|\n)[ \t]*(?:rtk[ \t]+)?(node[ \t]+(?:--version|-v\b|--input-type|-e\b|(?:\.\/)?check\.mjs)[\s\S]*)/);
  const privateContent = value=>containsGuideReference(value) || /RTK_\w+=|_TOKEN=|_KEY=/i.test(value);
  if (!start || privateContent(start[1]))
    return {command:'node',status,shellExit,output:'',partial:true,uncertain:true};
  const excerpt=start[1];
  const mixed = start.index>0 || privateContent(output);
  const lines = mixed ? output.split('\n').filter(line=>
    /^(?:import: 1 \/ neu|exit:\d+|AssertionError\b.*|v\d+\.\d+\.\d+|ok)$/.test(line)).join('\n') : output;
  const uncertain = mixed || !nodeExitKnown(text,status,shellExit,output);
  return {command:excerpt.slice(0,1200),status,shellExit,output:lines.slice(0,1600),
    partial:mixed || lines.length>1600 || excerpt.length>1200,uncertain};
}
