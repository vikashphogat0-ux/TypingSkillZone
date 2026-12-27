import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../admin-passages.html', import.meta.url), 'utf8');
const script = await readFile(new URL('../src/components/admin-passages.js', import.meta.url), 'utf8');
const draftStore = await readFile(new URL('../src/components/passage-import-draft-store.js', import.meta.url), 'utf8');

test('existing Passage Studio explains exact per-file profile assignment', () => {
  assert.match(html, /Assign each source file to its exact examination profile/);
  assert.match(script, /queue-profile-assignment/);
  assert.match(script, /Assign '\\+f\\.filename\\+' to examination profile/);
});

test('uploaded source files retain a destination profile and can be reassigned', () => {
  assert.match(script, /targetExamId:mapped\\.examId\\|\\|\\(mapped\\.needsManualAssignment&&file\\.relativePath\\?null:Number\\(currentExam\\(\\)\\?\\.id\\)\\|\\|null\\)/);
  assert.match(script, /f\\.targetExamId=Number\\(assignment\\.value\\)\\|\\|null/);
  assert.match(script, /if\\(f\\.targetExamId\\)selectQueue\\(i\\)/);
  assert.match(script, /queue\\.filter\\(item=>item\\.sourceBatchId===f\\.sourceBatchId\\)/);
});

test('save groups candidates by destination profile and uses grouped API', () => {
  assert.match(script, /const groups=new Map\\(\\)/);
  assert.match(script, /groups\\.set\\(examId/);
  assert.match(script, /\\/api\\/admin\\/passages\\/import-batch/);
  assert.match(script, /language:plan\\.group\\.exam\\.language/);
  assert.match(script, /formatterConfig:first\\.config\\|\\|config\\(\\)/);
});

test('existing single-profile edit path remains available', () => {
  assert.match(script, /if\\(editing\\)/);
  assert.ok(script.includes("'/api/admin/passages/'+editing.id"));
});

test('profile assignment loads candidate settings before applying destination profile constraints', () => {
  const start = script.indexOf('function selectQueue(index)');
  const end = script.indexOf('function syncCurrent()', start);
  const selectQueue = script.slice(start, end);
  assert.ok(selectQueue.indexOf('setConfig(item.config||defaults)') < selectQueue.indexOf('applyProfileFontRule()'));
});

test('Passage Studio wires ZIP input and optional CSV manifest to exact profile resolution', () => {
  assert.ok(html.includes('accept=".txt,.docx,.doc,.pdf,.html,.htm,.rtf,.md,.csv,.zip'));
  assert.match(html, /passage-manifest/);
  assert.match(script, /extractPassageZip/);
  assert.ok(script.includes('file=>/\\\\.zip$/i.test'));
  assert.match(script, /parsePassageManifest/);
  assert.match(script, /resolveArchiveProfile/);
  assert.match(script, /Folder path has no exact active profile code; assign manually/);
});

test('idempotent server skips are reported separately and removed from retry queue', () => {
  assert.match(script, /let saved=\\[\\],importRejected=\\[\\],importSkipped=\\[\\]/);
  assert.match(script, /importSkipped\\.push\\(\\{index:target\\.index,filename:target\\.item\\.filename,passageId:skipped\\.passageId/);
  assert.doesNotMatch(script, /if\\(target\\)importRejected\\.push\\(\\{index:target\\.index,filename:target\\.item\\.filename,error:skipped\\.reason/);
  assert.match(script, /already-imported passage\\(s\\) were recognized and not duplicated/);
  assert.match(script, /const failedIndexes=new Set\\(importRejected\\.map/);
});

test('Passage Studio persists candidate source and stable IDs in browser IndexedDB before upload', () => {
  assert.match(script, /savePassageImportDraft, loadPassageImportDraft, clearPassageImportDraft/);
  assert.match(script, /const ensureImportIdentity=items=>/);
  assert.match(script, /clientFileId=secureId\\(\\)/);
  assert.match(script, /await persistImportDraft\\(\\);[\\s\\S]+import-batch-resumable/);
  assert.match(draftStore, /indexedDB/);
  assert.match(draftStore, /savePassageImportDraft/);
});

test('Passage Studio restores the local queue and reconciles server checkpoints after refresh', () => {
  assert.match(script, /async function restoreImportDraft\\(\\)/);
  assert.match(script, /loadPassageImportDraft\\(draftOwnerId\\)/);
  assert.match(script, /\\/api\\/admin\\/passages\\/import-batches\\//);
  assert.match(script, /imported.*skipped.*includes\\(saved\\.status\\)/);
  assert.match(script, /await restoreImportDraft\\(\\)/);
});

test('expired batches are reconciled before the retry queue receives new candidate IDs', () => {
  const start = script.indexOf('async function savePassages');
  const end = script.indexOf('function statusPill', start);
  const save = script.slice(start, end);
  assert.match(save, /if\\(error\\.status===410\\)/);
  assert.match(save, /api\\('\\/api\\/admin\\/passages\\/import-batches\\//);
  assert.match(save, /completedIds=new Set/);
  assert.match(save, /pendingCandidates\\.forEach\\(item=>\\{item\\.clientFileId=secureId\\(\\)/);
});

test('starting a new workspace clears the previous local recovery draft', () => {
  const start = script.indexOf('function newPassage()');
  const end = script.indexOf('function sourceToggle()', start);
  const block = script.slice(start, end);
  assert.match(block, /importBatchId=null/);
  assert.match(block, /clearPassageImportDraft\\(draftOwnerId\\)/);
});
