'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app/static/app.js','utf8');
const start=source.indexOf('function showMissingCoursePrompt(){');
const end=source.indexOf('async function watchBulkRerun(',start);
assert.ok(start>0 && end>start,'Missing-course workflow was not found');
const elems={
 'missing-course-number-select':{value:''},
 'missing-course-preview':{innerHTML:''},
};
let modalHtml='';
const ctx={
 S:{institutions:[{id:3,short_name:'OCC',catalog_url:'https://colss-prod.ec.sunyocc.edu/Student/Student/Courses'}],
    user:{role:'admin'},missingCourses:[],poll:null,missingChoiceContext:null},
 isAdmin:()=>true,
 modalHead:title=>`<h2>${title}</h2>`,
 modal:html=>{modalHtml=html},
 aButton:(label,act,extra='')=>`<button data-act="${act}" ${extra}>${label}</button>`,
 esc:x=>String(x),attr:x=>String(x),
 $:id=>elems[id]||null,
 MYOCC_URL:'https://colss-prod.ec.sunyocc.edu/Student/Courses',
 isOCCProfile:cfg=>cfg.short_name==='OCC',
 isMyOCC:x=>/\/Student\/Courses/.test(x),
 catalogSubjectUrl:(base,prefix)=>`${base}?subject=${prefix}`,
 notify:()=>{},
 clearInterval:()=>{},setInterval:()=>123,
 api:async()=>({choices:[
  {id:51,import_id:12,code:'CIS-125',title:'Computer Concepts',description:'An introductory computing course.',source_url:'https://catalog.example.edu/cis-125'},
  {id:52,import_id:12,code:'CIS-130',title:'Web Development',description:'An introductory web development course.',source_url:'https://catalog.example.edu/cis-130'},
 ]}),
};
vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
(async()=>{
 const lookup=vm.runInContext("missingLookupSource({code:'CIS-130',institution_id:3,year:'2026-2027'})",ctx);
 assert.equal(lookup.seed_url,'https://colss-prod.ec.sunyocc.edu/Student/Courses');
 assert.equal(lookup.subject_codes,'CIS');
 await vm.runInContext("showMissingPrefixChoices({code:'CIS-130',institution_id:3,year:'2026-2027'})",ctx);
 assert.match(modalHtml,/Course number from CIS results/);
 assert.match(modalHtml,/CIS-125/);assert.match(modalHtml,/CIS-130/);
 assert.equal(elems['missing-course-number-select'].value,'52');
 assert.equal(ctx.S.missingChoiceContext.choices.length,2);
 elems['missing-course-number-select'].value='52';
 vm.runInContext('renderMissingCoursePreview()',ctx);
 assert.match(elems['missing-course-preview'].innerHTML,/Web Development/);
 assert.match(source,/data-act="missing-choice-review"|missing-choice-review/);
 assert.match(source,/record.code!==context.code/);
 assert.match(source,/missing-course-number-select/);
 assert.match(source,/missing-courses-prompt/);
 console.log('PASS prefix-first course selection, verified course number UI and canonical OCC URL');
})().catch(err=>{console.error(err);process.exitCode=1});
