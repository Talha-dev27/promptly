'use strict';
const icons={sliders:'M4 7h16M4 17h16M9 4v6M15 14v6',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',bookmark:'M6 3h12v18l-6-4-6 4z',pen:'m14 5 5 5M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z',briefcase:'M3 7h18v14H3zM8 7V3h8v4M3 12c6 4 12 4 18 0M10 13h4',book:'M12 5c-3-2-6-2-10-1v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1v15',code:'m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',bulb:'M9 18h6M9 21h6M8 15a7 7 0 1 1 8 0l-1 3H9z',sun:'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',document:'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5M12 17h.01',lock:'M5 10h14v11H5zM8 10V6a4 4 0 0 1 8 0v4M12 14v3',check:'m5 12 4 4 10-10',copy:'M8 8h13v13H8zM16 8V3H3v13h5',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'};
function icon(name){return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]||icons.document}"/></svg>`;}
function hydrateIcons(root=document){root.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));}hydrateIcons();
const $=id=>document.getElementById(id);
const fields=['idea','audience','context','requirements','tone','format','length','model'];
let step=0,purpose='writing',generated=false,toastTimer,saveId=null;
const purposes={
 writing:{label:'Writing',role:'an experienced writer and editor',guidance:['Match the language and level of detail to the intended reader.','Use a clear structure, specific language, and natural phrasing.','Deliver the requested writing itself; avoid generic advice unless requested.']},
 work:{label:'Work & business',role:'a practical business strategist and communication specialist',guidance:['Make the output actionable and relevant to the stated business situation.','Distinguish supplied facts from assumptions; do not invent business metrics or results.','When recommending actions, include priorities, trade-offs, and concrete next steps.']},
 learning:{label:'Learning',role:'a patient tutor and learning designer',guidance:['Explain ideas in plain language appropriate to the learner’s current level.','Build from foundational ideas to more advanced ones, with relevant examples.','Include a short practice exercise or understanding check when it serves the learning goal.']},
 coding:{label:'Coding',role:'an experienced software engineer',guidance:['Respect the specified language, framework, environment, and existing constraints.','Provide a complete, usable solution with setup or usage instructions where needed.','Consider error handling, relevant edge cases, security, and accessibility.','Explain how to verify the result. Do not claim to have run code or tests unless you actually did.']},
 creative:{label:'Creative ideas',role:'a creative director and thoughtful brainstorming partner',guidance:['Offer distinct, specific ideas that fit the brief rather than minor variations of one idea.','Explain briefly why each proposed idea fits the audience and constraints.','Favor original, practical suggestions; do not invent evidence of originality or availability.']},
 everyday:{label:'Everyday life',role:'a practical planning and problem-solving assistant',guidance:['Keep suggestions realistic for the stated time, budget, and resources.','Make the result easy to act on with clear priorities and manageable steps.','Identify trade-offs and details that need to be checked before acting.']}
};
const templates=[
 {title:'An email that lands right',purpose:'writing',icon:'pen',description:'Find the right words for a tricky client conversation.',idea:'Write a friendly email to a client explaining that their project will be delivered three days later than planned.',audience:'A long-term client who values honest communication.',context:'The delay is due to a final quality check. The new delivery date is Friday.',requirements:'Take responsibility, confirm the new date, and offer a brief progress update. Keep it under 180 words. Avoid excuses.',tone:'Warm & friendly',format:'Email or message'},
 {title:'A plan with a next step',purpose:'work',icon:'briefcase',description:'Turn a business goal into a realistic action plan.',idea:'Create a 30-day launch plan for a small online handmade stationery shop.',audience:'A first-time business owner working alone.',context:'I can spend 10 hours per week and have a $300 marketing budget.',requirements:'Organize by week. Include priorities, estimated costs, and a measurable goal for each week. Stay within the budget.',format:'Table'},
 {title:'Make a hard thing click',purpose:'learning',icon:'book',description:'Understand a new topic without getting lost in jargon.',idea:'Teach me how compound interest works and why it matters for saving.',audience:'A beginner who is comfortable with basic arithmetic.',requirements:'Use a simple worked example. Define any unfamiliar terms. End with three practice questions and answers.',tone:'Simple & easy to understand',format:'Step-by-step guide'},
 {title:'Build something useful',purpose:'coding',icon:'code',description:'Give a coding assistant a precise, testable brief.',idea:'Build an accessible to-do list in HTML, CSS, and JavaScript.',context:'I want to run it directly in a browser with no build tools or external dependencies.',requirements:'Support adding, completing, and deleting tasks. Save tasks in localStorage. Include keyboard navigation, empty states, and mobile styling.',format:'Code with explanation'},
 {title:'Ideas with a little spark',purpose:'creative',icon:'bulb',description:'Find a fresh angle for your next creative project.',idea:'Brainstorm launch campaign ideas for a neighborhood plant shop.',audience:'Young professionals living in small apartments.',context:'The shop focuses on low-maintenance indoor plants and friendly beginner advice.',requirements:'Give five distinct concepts, each with a headline, a social post idea, and a low-cost in-store activity.',tone:'Creative & playful',format:'Bullet points'},
 {title:'Make the week easier',purpose:'everyday',icon:'sun',description:'Build a practical plan around your real-life constraints.',idea:'Create a five-day vegetarian dinner plan for two adults.',context:'We have 30 minutes to cook each evening and a $70 grocery budget.',requirements:'Reuse ingredients to reduce waste. Include a combined shopping list and estimated costs. No mushrooms. State that actual prices vary by location.',format:'Table'}
];
function getData(){return Object.fromEntries(fields.map(id=>[id,$(id).value.trim()]));}
function setPurpose(value){purpose=value;document.querySelectorAll('.purpose').forEach(b=>{const selected=b.dataset.purpose===value;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});}
function readSaved(){try{const result=JSON.parse(localStorage.getItem('promptly-saved')||'[]');return Array.isArray(result)?result.filter(x=>x&&typeof x.id==='string'&&typeof x.prompt==='string'&&typeof x.title==='string'&&purposes[x.purpose]).slice(0,50):[];}catch{return [];}}
function updateSavedCount(){$('saved-count').textContent=readSaved().length;}
function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3300);}
function showView(view){document.querySelectorAll('.view').forEach(el=>el.hidden=el.id!==view+'-view');document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));const labels={builder:'Prompt builder',templates:'Prompt templates',saved:'Saved prompts'};$('breadcrumb').innerHTML=`Workspace <span>/</span> <strong>${labels[view]}</strong>`;if(view==='saved')renderSaved();}
function validateIdea(){const valid=!!$('idea').value.trim();$('idea-error').hidden=valid;$('idea').setAttribute('aria-invalid',String(!valid));if(!valid){showStep(0);$('idea').focus();}return valid;}
function showStep(index){step=index;document.querySelectorAll('.step-panel').forEach(p=>p.hidden=Number(p.dataset.panel)!==index);document.querySelectorAll('.step').forEach(b=>{const n=Number(b.dataset.step);b.classList.toggle('active',n===index);b.classList.toggle('done',n<index);b.querySelector('span').textContent=n<index?'✓':String(n+1);if(n===index)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});$('back-button').hidden=index===0;$('step-caption').textContent=`STEP ${index+1} OF 3`;$('continue-button').innerHTML=[`Add the details <span>→</span>`,`Make it yours <span>→</span>`,`${generated?'Rebuild':'Build'} my prompt <span>↗</span>`][index];}
function updateWordCount(){const value=$('prompt-output').value.trim();$('word-count').textContent=`${value?value.split(/\s+/).length:0} words · ${$('model').value}`;}
function displayPrompt(value){generated=true;$('empty-preview').hidden=true;$('result-preview').hidden=false;$('prompt-output').value=value;$('preview-status').innerHTML='<i></i> READY TO USE';updateWordCount();showStep(step);}
function markChanged(){if(generated){$('preview-status').innerHTML='<i></i> REBUILD TO UPDATE';}updateWordCount();}
function applyTemplate(t){$('generation-error').hidden=true;fields.forEach(id=>{const defaults={tone:'Clear & professional',format:'Let the AI choose',length:'Balanced',model:'Any AI tool'};$(id).value=t[id]||defaults[id]||'';});setPurpose(t.purpose);saveId=null;generated=false;$('empty-preview').hidden=false;$('result-preview').hidden=true;$('preview-status').innerHTML='<i></i> IN THE MAKING';$('idea-count').textContent=`${$('idea').value.length.toLocaleString()} / 5,000`;$('idea-error').hidden=true;showView('builder');showStep(0);$('idea').focus();toast('A starting point, ready to make your own.');}
function resetBuilder(){$('generation-error').hidden=true;fields.forEach(id=>{const el=$(id);if(el.tagName==='SELECT')el.selectedIndex=0;else el.value='';});setPurpose('writing');generated=false;saveId=null;$('prompt-output').value='';$('empty-preview').hidden=false;$('result-preview').hidden=true;$('preview-status').innerHTML='<i></i> IN THE MAKING';$('idea-count').textContent='0 / 5,000';$('idea-error').hidden=true;showStep(0);showView('builder');$('idea').focus();}
function renderTemplates(){const grid=$('template-grid');for(const t of templates){const card=document.createElement('button');card.className='template-card';card.innerHTML=`<span class="template-icon">${icon(t.icon)}</span><span class="eyebrow">${purposes[t.purpose].label.toUpperCase()}</span><h3>${t.title}</h3><p>${t.description}</p><span class="template-use">Use this template &nbsp; ↗</span>`;card.addEventListener('click',()=>applyTemplate(t));grid.append(card);}}
function renderSaved(){const list=$('saved-list');list.replaceChildren();const saved=readSaved();if(!saved.length){const empty=document.createElement('div');empty.className='saved-empty';empty.innerHTML=`<span class="template-icon" style="margin:auto">${icon('bookmark')}</span><h2>A home for your best prompts.</h2><p>Build a prompt and use the bookmark button to keep it here.</p><button class="primary-button">Create a prompt <span>→</span></button>`;empty.querySelector('button').onclick=()=>showView('builder');list.append(empty);return;}saved.forEach(item=>{const card=document.createElement('article');card.className='saved-card';const info=document.createElement('div');const h=document.createElement('h3');h.textContent=item.title;const p=document.createElement('p');p.textContent=`${purposes[item.purpose].label} · Saved ${new Date(item.date).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}`;info.append(h,p);const actions=document.createElement('div');const open=document.createElement('button');open.className='secondary-button';open.textContent='Open prompt ↗';open.onclick=()=>{if(item.data){fields.forEach(id=>{$(id).value=item.data[id]||'';});}setPurpose(item.purpose);saveId=item.id;$('idea-count').textContent=`${$('idea').value.length.toLocaleString()} / 5,000`;showView('builder');showStep(2);displayPrompt(item.prompt);};const remove=document.createElement('button');remove.className='icon-button';remove.setAttribute('aria-label',`Delete ${item.title}`);remove.textContent='×';remove.onclick=()=>{try{localStorage.setItem('promptly-saved',JSON.stringify(readSaved().filter(s=>s.id!==item.id)));if(saveId===item.id)saveId=null;updateSavedCount();renderSaved();toast('Prompt removed from your collection.');}catch{toast('Unable to update storage in this browser.');}};actions.append(open,remove);card.append(info,actions);list.append(card);});}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));
document.querySelectorAll('[data-purpose]').forEach(b=>b.addEventListener('click',()=>{setPurpose(b.dataset.purpose);markChanged();}));
document.querySelectorAll('[data-step]').forEach(b=>b.addEventListener('click',()=>{const next=Number(b.dataset.step);if(next>0&&!validateIdea())return;showStep(next);}));
let pendingRequest = null;
let disabledControls = [];

function setGenerating(active) {
  $('generation-state').hidden = !active;
  $('preview-card').setAttribute('aria-busy', String(active));
  if (active) {
    disabledControls = Array.from(document.querySelectorAll('button, input, textarea, select'))
      .filter(control => control.id !== 'cancel-generation')
      .map(control => [control, control.disabled]);
    disabledControls.forEach(([control]) => { control.disabled = true; });
    $('continue-button').innerHTML = '<span class="button-spinner" aria-hidden="true"></span> Building your prompt';
    $('preview-status').innerHTML = '<i></i> WRITING YOUR PROMPT';
  } else {
    disabledControls.forEach(([control, wasDisabled]) => { control.disabled = wasDisabled; });
    disabledControls = [];
    showStep(step);
  }
}

$('prompt-form').noValidate = true;
$('prompt-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (pendingRequest || !validateIdea()) return;
  if (step < 2) { showStep(step + 1); return; }
  const data = { ...getData(), purpose };
  const controller = new AbortController();
  pendingRequest = controller;
  let timedOut = false;
  const previousStatus = $('preview-status').innerHTML;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 55_000);
  $('generation-error').hidden = true;
  setGenerating(true);
  try {
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal: controller.signal,
    });
    let result;
    try { result = await response.json(); }
    catch { throw new Error('The prompt service could not be reached. Please try again later.'); }
    if (!response.ok) throw new Error(result?.error?.message || 'We couldn’t build your prompt. Please try again.');
    if (typeof result.prompt !== 'string' || !result.prompt.trim()) {
      throw new Error('The service returned an empty prompt. Please try again.');
    }
    saveId = null;
    displayPrompt(result.prompt);
    $('preview-status').innerHTML = '<i></i> AI GENERATED';
    toast('Your AI-written prompt is ready to edit and copy.');
    if (matchMedia('(max-width:960px)').matches) {
      $('result-preview').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    }
  } catch (error) {
    $('preview-status').innerHTML = previousStatus;
    if (controller.signal.aborted && !timedOut) {
      toast('Generation cancelled. Your answers are still here.');
    } else {
      $('generation-error').textContent = timedOut
        ? 'That took too long. Your answers are still here—please try again.'
        : error instanceof TypeError
          ? 'Couldn’t connect. Check your connection and try again.'
          : error.message;
      $('generation-error').hidden = false;
    }
  } finally {
    clearTimeout(timer);
    pendingRequest = null;
    setGenerating(false);
  }
});
$('cancel-generation').addEventListener('click', () => pendingRequest?.abort());
$('back-button').addEventListener('click',()=>showStep(Math.max(0,step-1)));
fields.forEach(id=>$(id).addEventListener('input',()=>{if(id==='idea'){$('idea-count').textContent=`${$('idea').value.length.toLocaleString()} / 5,000`;if($('idea').value.trim()){$('idea-error').hidden=true;$('idea').setAttribute('aria-invalid','false');}}markChanged();}));
$('example-button').addEventListener('click',()=>applyTemplate(templates.find(t=>t.purpose===purpose)));
$('prompt-output').addEventListener('input',updateWordCount);
$('copy-button').addEventListener('click',async()=>{const value=$('prompt-output').value;if(!value.trim()){toast('Add some prompt text before copying.');return;}try{await navigator.clipboard.writeText(value);}catch{const start=$('prompt-output').selectionStart,end=$('prompt-output').selectionEnd;$('prompt-output').focus();$('prompt-output').select();let copied=false;try{copied=document.execCommand('copy');}catch{}if(!copied){toast('Select the prompt and use your device’s Copy command.');return;}$('prompt-output').setSelectionRange(start,end);}toast('Copied. Paste it into your favorite AI tool.');$('copy-button').innerHTML=icon('check')+' Copied!';setTimeout(()=>$('copy-button').innerHTML=icon('copy')+' Copy prompt',2000);});
$('save-button').addEventListener('click',()=>{const value=$('prompt-output').value;if(!value.trim()){toast('Add some prompt text before saving.');return;}const saved=readSaved();const item={id:saveId||crypto.randomUUID(),title:$('idea').value.trim().slice(0,100)||'Untitled prompt',purpose,date:new Date().toISOString(),data:getData(),prompt:value};const previous=saved.findIndex(s=>s.id===item.id);if(previous>=0)saved[previous]=item;else{if(saved.length>=50){toast('Your collection holds 50 prompts. Remove one to save another.');return;}saved.unshift(item);}try{localStorage.setItem('promptly-saved',JSON.stringify(saved));saveId=item.id;updateSavedCount();toast(previous>=0?'Your saved prompt has been updated.':'Saved to your collection on this device.');}catch{toast('Browser storage is unavailable. Download your prompt to keep it.');}});
$('download-button').addEventListener('click',()=>{const value=$('prompt-output').value;if(!value.trim()){toast('Add some prompt text before downloading.');return;}const url=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='promptly-'+purpose+'-prompt.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Your prompt has been downloaded.');});
$('new-button').addEventListener('click',resetBuilder);
for(const id of ['help-button','guide-open'])$(id).addEventListener('click',()=>$('guide-dialog').showModal());document.querySelector('.dialog-close').addEventListener('click',()=>$('guide-dialog').close());$('guide-done').addEventListener('click',()=>$('guide-dialog').close());$('guide-dialog').addEventListener('click',event=>{if(event.target===$('guide-dialog')){const r=$('guide-dialog').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('guide-dialog').close();}});
document.querySelector('.brand').addEventListener('click',event=>{event.preventDefault();if(!pendingRequest)showView('builder');});
renderTemplates();updateSavedCount();showStep(0);
