# evaluation

Use to compare agent behavior under fixed criteria before recommending a change. Establish the approved experiment scope, candidate variants, resource budget, and access first. Tools, models, execution, and any collaboration belong to the project and host. This method does not itself authorize agent runs or repository mutation.

## Preserve blinding

- Give candidates realistic project context. Hide the evaluation instructions, rubric and candidate identities. Never mention other candidates or show their work. Never request hidden reasoning or compliance self-reports.
- Use neutral labels and realistic paths. Remove clues to the condition or desired result. Check against the originals that decisions, constraints, code, test values and link targets retain their meaning.
- Keep identity checks separate from editing. Inspect the exact input the judge will receive, including link titles. Use normalized copies only to detect identities obscured by formatting.
- The judge may know its role. Hide model and variant identities and assess observable work on one common scale.

## Run a bounded comparison

1. Define the behavior, rubric (typically three to six concrete criteria), evidence needed for promotion and limitations to report.
2. Isolate each variant with equivalent context, inputs, permissions and resources. Check whether anything a candidate can read reveals its assigned variant.
3. Give each candidate the same natural user request. Use the agreed budget and method. Record failures and unequal conditions. Never silently substitute a better run.
4. Inspect only authorized task-local records. Exclude unrelated workspaces and private conversations. Give the judge the rubric, sanitized outputs and relevant anonymized execution evidence for each candidate. Distinguish observed actions and results from later independent checks. Limit claims where evidence is missing or ambiguous.
5. Read every output yourself. Check the verdict against the original artifacts and execution records. Explain disagreements and possible sources of bias or ambiguity in your synthesis.
6. If an identity or expected result leaked, mark the comparison compromised. Rerun only under corrected conditions within the approved budget. Otherwise report it as inconclusive. Never retrofit blinding after a biased run.

## Result

Report the variants, criteria, observed results, judge's verdict, your synthesis, and whether the evidence supports promotion. Include failed runs, exposure risks, missing records, and sampling limits. Evaluation informs the human decision; it does not automatically approve, install, or publish a change.
