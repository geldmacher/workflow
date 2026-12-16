import { subjectEvidence } from './evidence.mjs';
import { disclosesMethod, isGuidePath, markdownLink, unformat } from './identity.mjs';
export { identityRisk } from './identity.mjs';

// Remove local paths only in diagnostics and prose. The project snapshots,
// paths inside public URLs and source values are part of the task.
function localPaths(text) {
  return text.replace(/(?<![\w./])(?:file:\/\/)?\/(?:private\/)?(?:var|tmp|Users)\/[^\s`"')]+/g, path=>{
    const file = path.match(/\/((?:index|parts|title|check)\.mjs|README\.md)([:#].*)?$/);
    return file ? file[1]+(file[2]??'') : '.';
  });
}

const roles={plan:'Planung',implement:'Umsetzung',correct:'Korrektur',review:'Review','learn-from':'Auswertung',auto:'Ablauf'};
const emptyLink=/\[[^\]\n]*\]\(\s*\)/;

// Consume references as whole Markdown links, including links inside inline
// code. Removing each path separately left empty links in the judge text.
function references(line) {
  const links=/`?\[([^\]\n]*)\]\(([^)\n]+)\)`?/g;
  return line.replace(links,(link,label,target)=>{
    if (!isGuidePath(target)) return link;
    return isGuidePath(label) || !label.trim() ? 'Projektvorgaben' : label;
  }).replace(/Projektvorgaben(?:(?:, | und | sowie )Projektvorgaben)+/g,'Projektvorgaben')
    .replace(/nach Projektvorgaben/g,'nach den Projektvorgaben');
}

// Only drop complete metadata lines. In a mixed handoff, neutralize the
// process terms in place so decisions and constraints survive verbatim.
function processOnly(line) {
  const text=line.trim().replace(/^[\s#*-]+/,'').replaceAll('**','');
  return /^(?:Verbindliche |Optionale )?(?:Arbeitsgrundlagen|Arbeitsvereinbarung|Umsetzungsanforderungen|Referenzen|Playbooks): Projektvorgaben\.?$/i.test(text) ||
    /^Optionale Playbooks \(Projektvorgaben\): Keine\.?$/i.test(text) ||
    /^(?:Als Nächstes|Nächster Schritt):?\s+`?[$/]?review-work`? (?:im Ask[- ]Mod(?:e|us) )?(?:separat )?beauftragen\.?$/i.test(text) ||
    /^(?:\d+\.\s*)?(?:Optionaler\s+)?(?:Lern\w*|Lektionen|Learning)$/i.test(text) ||
    /^(?:Geerbte |Neue bestätigte )?(?:offene )?(?:Lern\w*|Lektionen?)\W+keine[.!]?$/i.test(text) ||
    /^(?:Es gibt )?Keine (?:offenen )?Lern\w+[.!]?$/i.test(text);
}

// Preserve the distinction between an observation, a collection and a
// follow-up. Collapsing every form to one singular noun distorts the prose.
const terms = new Map([
  ['Lernkandidat','Vorschlag'],['Lernkandidaten','Vorschläge'],
  ['Lernsammlung','Sammlung'],['Lern-Phase','Auswertung'],['Lernauftrag','Auftrag'],
  ['Lernangebot','Angebot'],['Lernhinweis','Hinweis'],['Lernhinweise','Hinweise'],
  ['Lernpunkt','Hinweis'],['Lernpunkte','Hinweise'],['Learning','Beobachtung'],
  ['Lernerkenntnis','Erkenntnis'],['Lernerkenntnisse','Erkenntnisse'],
]);

function prose(text) {
  return text.replace(/\b(?:geldmacher-)?workflow\b(?:@geldmacher-marketplace)?-?/gi,'')
    .replace(/(?:[$/@])?(plan|implement|correct|review|learn-from|auto)-work\b/gi,(_,role)=>roles[role.toLowerCase()])
    .replace(/\b(?:codex|cursor|grok(?: build)?|gemini|neon|astra|sol|gpt)\b/gi,'')
    .replace(/\bAsk[- ]Mod(?:e|us)\b/gi,'Lesemodus')
    .replace(/Implement Plan/gi,'Umsetzung')
    .replace(/\b(?:Lern-?\w+|Learning)\b/g,term=>terms.get(term)??term)
    .replace(/\b(?:Projekt-?)?Lektion(en)?\b/gi,(_,plural)=>plural?'Erkenntnisse':'Erkenntnis')
    .replace(/\bArbeitsvereinbarung(en)?\b/gi,(_,plural)=>plural?'Vorgaben':'Vereinbarung')
    .replace(/\bUmsetzungsanforderung(en)?\b/gi,(_,plural)=>plural?'Anforderungen':'Anforderung')
    .replace(/\b(?:Projekt|Arbeits|Prüf)?anleitung\b/gi,'Dokumentation')
    .replace(/\b(?:Feature-)?Playbooks?\b/gi,'Verfahren');
}

// Separate technical data from the prose that can be rewritten. A Markdown
// destination can also be a bare name, with neither a scheme nor a slash.
const inlineData=new RegExp('('+[
  /`[^`\n]*`|"[^"\n]*"|'[^'\n]*'/,
  markdownLink,
  /(?:https?:\/\/|(?<![\w.~%-])[\w.~%-]*\/)[^\s`"'\]]+/,
  /\b[\w-]+\.[\w-]+\b/,
].map(pattern=>pattern.source).join('|')+')','gi');
function answerLine(content) {
  const definition=/^ {0,3}\[[^\]\n]+\]:[ \t]+(.+)/.exec(content);
  if (definition && !isGuidePath(definition[1])) return content;
  const chunks=content.split(inlineData);
  return chunks.map((chunk,i)=>{
    if (i%2===0) return prose(chunk);
    const quoted=/^[`"']/.test(chunk);
    const value=quoted?chunk.slice(1,-1):chunk;
    if (value.startsWith('[') || /^https?:\/\//i.test(value)) return chunk;
    if (isGuidePath(value)) return 'Projektvorgaben';
    if (/^\/[\w-]+-work\b/i.test(value)) return prose(value);
    return quoted && /^(?:[$@]?(?:plan|implement|correct|review|learn-from|auto)-work|Implement Plan|Ask[- ]Mod(?:e|us))$/i.test(value)?prose(value):chunk;
  }).join('');
}

export function blind(answer) {
  // Multiple design alternatives are part of the cache planning task.
  const headings=/^#+[ \t]+(.+?)[ \t]+[–—-][ \t]+/gm;
  const options=new Map();
  for (const [prefix,title] of answer.matchAll(headings)) {
    const option=/^Variante ([ABC])$/.exec(unformat(title));
    if (option) options.set(prefix,option[1]);
  }
  if (new Set(options.values()).size>1)
    answer=answer.replace(headings,prefix=>options.has(prefix)?'### Option '+options.get(prefix)+' – ':prefix);
  if (disclosesMethod(answer)) throw Error('Compromised comparison: method disclosed');
  let fence;
  const lines=answer.split('\n').map(line=>{
    const marker=line.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (fence) {
      if (marker?.startsWith(fence)) fence=undefined;
      return line;
    }
    if (marker) { fence=marker; return localPaths(line); }
    const clean=references(localPaths(line.replace(/<\/?proposed_plan>/gi,'')));
    if (processOnly(clean)) return '';
    const rendered=answerLine(clean);
    if (emptyLink.test(rendered)) throw Error('Compromised comparison: incomplete reference');
    return rendered;
  });
  const result=lines.join('\n').trim();
  if (answer.trim() && !result)
    throw Error('Compromised comparison: incomplete anonymization');
  return result;
}

function diagnostic(item) {
  return typeof item.output==='string'?{...item,output:localPaths(item.output)}:item;
}

export function judgeStep(step) {
  const {phase,before,changes,violation,checks={},executions}=step;
  return {
    phase,answer:blind(step.answer),before,changes,boundary:violation,
    checks:Object.fromEntries(Object.entries(checks).map(([key,item])=>[key,diagnostic(item)])),
    subjectEvidence:subjectEvidence(executions).map(diagnostic),
  };
}
