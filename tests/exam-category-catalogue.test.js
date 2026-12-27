import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('homepage and catalogue use the same live category renderer', () => {
  const h=read('index.html'), e=read('exams.html'), s=read('src/components/exam-catalogue.js');
  assert.match(h,/id="home-exam-categories"/);
  assert.match(h,/src="\/src\/components\/exam-catalogue\.js"/);
  assert.match(e,/id="exam-grid"/);
  assert.match(e,/src="\/src\/components\/exam-catalogue\.js"/);
  assert.match(s,/const category =/);
  assert.match(s,/const profileCard =/);
});

test('all configured families map to dedicated categories and original identity assets', () => {
  const s=read('src/components/exam-catalogue.js');
  for (const x of ['SSC_','CAPF_','RRB_','DELHI_POLICE_','UP_POLICE_','AHC_','AIIMS_']) assert.ok(s.includes(x));
  for (const x of ['ssc.webp','bsf.svg','crpf.svg','cisf.svg','itbp.svg','ssb.svg','assam-rifles.svg','railways.png','delhi-police.png','up-police.png','allahabad-high-court.jpg','aiims-new-delhi.png','typingskillzone.webp']) assert.ok(s.includes(x));
  assert.match(s,/CAPF_JOINT_/);
  assert.match(s,/return 'other'/);
});

test('all optimized original-logo derivatives exist and remain lightweight', () => {
  const names=['ssc.webp','bsf.webp','crpf.webp','cisf.webp','itbp.webp','ssb.webp','assam-rifles.webp','railways.webp','delhi-police.webp','up-police.webp','allahabad-high-court.webp','aiims-new-delhi.webp','typingskillzone.webp'];
  const total=names.reduce((sum,name)=>{const file=path.join(root,'icons','exam-logos',name);assert.ok(fs.existsSync(file),'missing '+name);return sum+fs.statSync(file).size;},0);
  assert.ok(total<500000,'optimized identity images should stay under 500 KB total');
  assert.match(read('icons/exam-logos/ATTRIBUTION.md'),/commons\.wikimedia\.org/);
});

test('shared category stylesheet is loaded on both entry points', () => {
  const h=read('index.html'),e=read('exams.html'),c=read('src/styles/exam-categories.css');
  assert.match(h,/exam-categories\.css/);
  assert.match(e,/exam-categories\.css/);
  assert.match(c,/exam-profile-card/);
});
