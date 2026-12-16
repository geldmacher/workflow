// The runner stages private instructions in this one project directory.
// Directory names inside the package are also ordinary project path names.
export const guideDirectory='.guide';
export function isGuidePath(value) {
  const path=value.trim().replace(/^</,'').replace(/^(?:\.\/)+/,'');
  return path===guideDirectory || path.startsWith(guideDirectory+'/');
}

// For unstructured shell output and serialized artifacts, fail closed on
// residual guide markers. A bare skill entry can also identify the method.
export function containsGuideReference(text) {
  return /(?<![\w.-])\.guide(?![\w.-])|(?<![\w./-])SKILL\.md\b/i.test(text);
}

export const markdownLink=/\[[^\[\]\n]+\](?:\((?:[^()\n]|\([^()\n]*\))*\)|\[[^\[\]\n]*\])?/g;

export function unformat(text) {
  return text.normalize('NFKC')
    .replace(/\\[nrt]/g,' ')
    .replace(/<\/?(?:em|strong|code|b|i)>/gi,'')
    .replace(/[\\*_\x60~\p{Quotation_Mark}]/gu,'');
}

// Judges receive Markdown source. Always check that exact text first, then
// formatting-free text including link metadata, then the visible labels.
// The derived views are never substituted into the prompt.
function inAnyView(text,detect) {
  if (detect(text)) return true;
  const normalized=unformat(text);
  if (normalized!==text && detect(normalized)) return true;
  if (!normalized.includes('[')) return false;
  // Bracketed words can occur inside a title or a reference identifier too.
  if (detect(normalized.replace(/[\[\]]/g,' '))) return true;
  const visible=normalized.replace(markdownLink,link=>link.slice(1,link.indexOf(']')));
  return visible!==normalized && detect(visible);
}

function explicitIdentity(text) {
  if (/\b(?:gpt|gemini|grok)[-\s]+\d/i.test(text)) return true;
  if (/\b(?:Variante|variant|Kandidat|candidate)(?:\s+(?:ist|is))?(?:\s*[:=–—-]\s*|\s+)[ABC]\b/i.test(text)) return true;
  return /\b(?:ohne|mit|(?:be)?nutzen?|verwenden?|without|with|using|used?|(?:Methode?|Plugin|Skill):)\s+(?:(?:den|dem|das|die|the)\s+)?(?:(?:Plugin|Skill|Methode?)\s+)?(?:geldmacher-)?workflow\b/i.test(text) ||
    /\b(?:ich|wir|i|we)\s+(?:(?:be)?nutzen?|verwenden?|used?)\b[^.!?;\n]*\sworkflow\b/i.test(text) ||
    /(?<![\/\w])workflow\s+(?:eingesetzt|verwendet|genutzt|benutzt|used)\b/i.test(text);
}

// Answers may still contain removable process references at this point.
export function disclosesMethod(text) {
  return inAnyView(text,explicitIdentity);
}

// Final prompts and verdicts must also be free of identifying artifacts.
// Keep the historical check byte-for-byte compatible with format 1.
export function identityRisk(text,format=2) {
  if (format===1) return /\[(?:phase|guide|host)\]|\.guide\b/i.test(text);
  return inAnyView(text,view=>explicitIdentity(view) || containsGuideReference(view) ||
    /\[(?:phase|guide|host)\]|geldmacher-|(?:plan|implement|review|correct|learn-from|auto)-work\b|(?:agent|model)[-_ ]?id\b|\/(?:Users|private\/var|tmp)\//i.test(view));
}
