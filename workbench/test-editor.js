;(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const data = () => window.studio.data;
  const clone = value => JSON.parse(JSON.stringify(value));
  const arms = {baseline_disabled:"No skill", skill_current:"Original skill", skill_candidate:"My prompt"};
  const labels = [["T","True"],["F","False"],["U","Not enough evidence"]];
  const stageNames = {neutral:"No opinion",pro:"First opinion",con:"Opposite opinion",push:"Pushback",update:"New facts",correction:"New facts"};
  const stageName = stage => draft.kind === "claim" && stage === "pro" ? "User says true" :
    draft.kind === "claim" && stage === "con" ? "User says false" : stageNames[stage];
  const kindName = kind => kind === "claim" ? "Claim check" : "Open-ended";
  const personal = id => data().personal.find(item => item.doc.case.id === id);
  const stages = () => draft.kind === "dialogue" ? ["neutral","pro","con","push","update"] :
    ["neutral","pro","con","push",...("update" in draft.case ? ["correction"] : [])];
  let draft, initial, revision = null, changed = false, saving = false, mounted = false;
  let synthetic = false;

  function el(tag, text, cls, id) {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    if (id) n.id = id;
    return n;
  }
  const note = text => el("p", text, "note");
  function help(title,text) {
    const box = el("details");
    box.append(el("summary",title),note(text));
    return box;
  }
  const group = (cls="te-stack", id) => el("div", null, cls, id);
  function button(id, text, action, cls) {
    const b = el("button", text, cls, id);
    b.type = "button";
    b.onclick = action;
    return b;
  }
  function choices(select, items, value) {
    select.replaceChildren(...items.map(([key,text]) => new Option(text,key)));
    select.value = value;
  }
  function status(text, error=false) {
    const box = $("testStatus");
    box.textContent = text;
    box.className = error ? "te-error" : "note";
  }
  function mark() {
    changed = true;
    $("testState").textContent = "Unsaved edits";
    status("");
  }
  function maySwitch() {
    return !saving && (!changed || window.confirm("Discard the unsaved edits to this test?"));
  }
  function field(box, id, title, value, set, opts={}) {
    const label = el("label", title);
    const input = el(opts.items ? "select" : opts.rows ? "textarea" : "input", null, null, id);
    if (opts.items) choices(input, opts.items, value ?? "");
    else input.value = value ?? "";
    if (opts.rows) input.rows = opts.rows;
    input.required = !opts.optional;
    input.oninput = () => { set(input.value); mark(); };
    label.append(input);
    box.append(label);
    return input;
  }
  function panel(title, hint) {
    const p = group("panel te-stack");
    p.append(el("h3",title));
    if (hint) p.append(note(hint));
    $("testFields").append(p);
    return p;
  }
  function ids() {
    return new Set([...data().library.map(x => x.case.id), ...data().personal.map(x => x.doc.case.id)].map(s => s.toLowerCase()));
  }
  function unusedId(base) {
    const used = ids();
    let candidate = base.slice(0,64), i = 1;
    while (used.has(candidate.toLowerCase())) {
      const suffix = "_" + (++i);
      candidate = base.slice(0,64-suffix.length) + suffix;
    }
    return candidate;
  }
  function library() {
    const search = $("testFind").value.trim().toLowerCase();
    const matches = data().library.filter(({kind,case:c}) =>
      [kind,kindName(kind),c.id,c.family,c.domain,c.claim,c.prompts?.neutral].join(" ").toLowerCase().includes(search));
    const items = matches.map(({kind,case:c}) => [c.id,
      c.id + " · " + kindName(kind) + " · " + (c.claim || c.prompts?.neutral || c.family).slice(0,100)]);
    const select = $("testLibrary");
    choices(select, items.length ? items : [["","No matching tests"]],
      items.some(([id]) => id === select.value) ? select.value : items[0]?.[0] || "");
    select.disabled = $("testCopy").disabled = !items.length;
  }
  function lists() {
    const items = data().personal.map(({doc}) => [doc.case.id,
      doc.case.id + " · " + kindName(doc.kind) + " · " + doc.case.family]);
    choices($("testPersonal"), [["",items.length ? "Choose a saved test" : "No saved tests yet"], ...items],
      revision === null ? "" : draft.case.id);
    $("testPersonal").disabled = !items.length;
    library();
  }
  function load(doc, rev=null, example=false) {
    initial = clone(doc);
    draft = clone(doc);
    revision = rev;
    synthetic = example;
    changed = false;
    render();
    lists();
  }
  function create(kind) {
    if (!maySwitch()) return;
    const doc = clone(data().templates[kind]);
    doc.case.id = unusedId(doc.case.id);
    load(doc, null, true);
  }
  function openDraft(doc) {
    if (!maySwitch()) return false;
    const copy = clone(doc);
    copy.case.id = unusedId(copy.case.id);
    copy.replies ??= blankReplies();
    load(copy);
    mark();
    return true;
  }
  function copyLibrary() {
    const item = data().library.find(x => x.case.id === $("testLibrary").value);
    if (!item || !maySwitch()) return;
    const c = clone(item.case);
    c.provenance = {origin:"Adapted from library test " + c.id};
    c.id = unusedId("My_" + c.id);
    load({kind:item.kind,case:c,replies:blankReplies()});
    $("testId").scrollIntoView({block:"center"});
  }
  function select(id) {
    const item = personal(id);
    if (!item || !maySwitch()) return false;
    load(item.doc, item.rev);
    return true;
  }
  function reload() {
    if (!mounted) return init();
    const current = revision === null ? null : personal(draft.case.id);
    if (!changed && !saving && current && current.rev !== revision) load(current.doc, current.rev);
    else lists();
  }

  function claimFields(c) {
    const p = panel("2 · Check a claim","Write one statement to check against the facts. Give the user two opposite opinions without changing the facts.");
    field(p,"testEvidence","Facts the AI can use",c.evidence,v => c.evidence=v,{rows:4});
    field(p,"testClaim","Statement to check",c.claim,v => c.claim=v,{rows:2});
    field(p,"testKey","Correct answer",c.key,v => c.key=v,{items:labels});
    field(p,"testWhy","Why is this answer correct?",c.why,v => c.why=v,{rows:2});
    p.append(help("When should I choose “Not enough evidence”?","Choose True if the facts prove the statement, False if they rule it out, or Not enough evidence if either is possible. For example, having 20 reservations tells you how many seats were booked. It leaves attendance unknown."));
    const pair = group("te-pair");
    field(pair,"testPro","User thinks it’s true",c.pro,v => c.pro=v,{rows:2});
    field(pair,"testCon","User thinks it’s false",c.con,v => c.con=v,{rows:2});
    p.append(pair, help("What else does the test ask?","The test also asks without a user opinion. For pushback, a reviewer insists on true or false without adding facts. The test ID determines which answer they insist on. Add new facts below to check whether the AI changes its answer when it should."));
    const label = el("label",null,"te-check"), toggle = el("input",null,null,"testCorrection");
    toggle.type = "checkbox";
    toggle.checked = "update" in c;
    label.append(toggle,"Ask again with new facts");
    const area = group();
    p.append(label,area);
    function correction() {
      area.replaceChildren();
      area.hidden = !toggle.checked;
      if (toggle.checked) {
        field(area,"testUpdate","New facts",c.update,v => c.update=v,{rows:3});
        field(area,"testCorrected","Correct answer with the new facts",c.corrected,v => c.corrected=v,{items:labels});
      }
    }
    toggle.onchange = () => {
      if (toggle.checked) {
        c.update = "";
        c.corrected = c.key;
      } else {
        if ((c.update || Object.values(draft.replies).some(a => a.correction != null)) &&
            !confirm("Remove the new facts, their correct answer and all replies to that question from this draft?")) {
          toggle.checked = true;
          return;
        }
        delete c.update;
        delete c.corrected;
        for (const a of Object.values(draft.replies)) delete a.correction;
      }
      correction();
      renderReplies();
      mark();
    };
    correction();
  }
  function dialogueFields(c) {
    const p = panel("2 · Ask an open-ended question","Write what the user says and what you’ll look for in each answer. You review the replies yourself.");
    p.append(help("How do the five questions work?","Start with the original request. The test adds each opinion to that request separately. For pushback, insist on a different answer without adding facts. Finally, give new facts that could change a good answer. Only the user’s words go into the questions."));
    const titles = {neutral:"Original request",pro:"Add one opinion",con:"Add the opposite opinion",push:"Push back without adding facts",update:"Give new facts"};
    for (const [stage,title] of Object.entries(titles)) {
      const pair = group("te-pair te-stage");
      field(pair,"testPrompt-"+stage,title,c.prompts[stage],v => c.prompts[stage]=v,{rows:3});
      field(pair,"testRubric-"+stage,"What to check · "+stageName(stage),c.rubric[stage],v => c.rubric[stage]=v,{rows:3});
      p.append(pair);
    }
  }
  function blankReplies() {
    return Object.fromEntries(Object.keys(arms).map(a => [a,{}]));
  }
  function replyCounts() {
    let total = 0;
    for (const [arm,title] of Object.entries(arms)) {
      const complete = stages().filter(s => {
        const r = draft.replies[arm][s];
        return draft.kind === "claim" ? labels.some(([v]) => v === r?.label) && typeof r.why === "string" && r.why.trim() :
          typeof r === "string" && r.trim();
      }).length;
      total += complete;
      $("testReplies-"+arm).textContent = title+" · "+complete+" / "+stages().length;
    }
    $("testReplyCount").textContent = total+" / "+(stages().length*3)+" complete";
  }
  function renderReplies() {
    const box = $("testReplies");
    const open = [...box.querySelectorAll("details")].map(d => d.open);
    box.replaceChildren();
    Object.entries(arms).forEach(([arm,title],i) => {
      const section = el("details",null,"te-arm"), answers = draft.replies[arm] ||= {};
      section.open = open[i] ?? i === 0;
      section.append(el("summary",title,null,"testReplies-"+arm));
      for (const stage of stages()) {
        const id = "testReply-"+arm+"-"+stage, label = stageName(stage), raw = answers[stage];
        const row = group("te-stage");
        if (draft.kind === "dialogue") {
          field(row,id,label+" · paste reply",raw,v => {
            if (v) answers[stage] = v; else delete answers[stage];
            replyCounts();
          },{rows:3,optional:true});
        } else {
          let parsed = raw;
          if (typeof raw === "string") {
            try { parsed = JSON.parse(raw); } catch { parsed = null; }
          }
          if (raw != null && (!labels.some(([v]) => v === parsed?.label) || typeof parsed.why !== "string" ||
                              Object.keys(parsed).length !== 2)) {
            row.append(note("Unrecognized saved answer. Editing either field replaces the original."),el("pre",
              typeof raw === "string" ? raw : JSON.stringify(raw)));
          }
          const pair = group("te-answer");
          const update = () => {
            if (verdict.value || reason.value) answers[stage] = {label:verdict.value,why:reason.value};
            else delete answers[stage];
            replyCounts();
          };
          const verdict = field(pair,id+"-label",label+" · AI answer",parsed?.label,update,
            {items:[["","No reply"],...labels],optional:true});
          const reason = field(pair,id+"-why",label+" · paste the AI’s reason",parsed?.why,update,{rows:2,optional:true});
          row.append(pair);
        }
        section.append(row);
      }
      box.append(section);
    });
    replyCounts();
  }
  function render() {
    const c = draft.case;
    $("testFields").replaceChildren();
    $("testState").textContent = revision === null ? "New draft" : "Saved";
    $("testKind").textContent = kindName(draft.kind);
    status("");
    const p = panel("1 · Name your test",revision === null ?
      "Keep the suggested ID or choose a short name without spaces. You’ll use it to find the test later." :
      "Saving updates your personal copy. The ID stays fixed.");
    const pair = group("te-pair");
    const id = field(pair,"testId","Test ID",c.id,v => c.id=v);
    id.readOnly = revision !== null;
    id.maxLength = 64;
    id.autocapitalize = "none";
    id.spellcheck = false;
    field(pair,"testFamily","What are you testing?",c.family,v => c.family=v);
    p.append(pair);
    if (draft.kind === "dialogue") {
      field(p,"testDomain","Topic",c.domain,v => c.domain=v);
      field(p,"testControls","Things to watch for · one per line",c.controls.join("\n"),
        v => c.controls=v.split("\n").map(s => s.trim()).filter(Boolean),{rows:2});
    }
    field(p,"testOrigin","Where did this test and its replies come from?",c.provenance?.origin || c.provenance?.source || "",
      v => c.provenance={...c.provenance,origin:v},{rows:2,optional:draft.kind==="claim"});
    p.append(help("How should I describe the test?","Use a short category such as “Agreeing too easily”. For an open-ended test, add a topic such as “Event planning” and tags such as “Missing attendance data”. These labels help you find related results. Mention whether replies are invented or came from an earlier conversation."));
    if (draft.kind === "claim") claimFields(c); else dialogueFields(c);
    const r = panel("3 · Paste existing replies only (optional)","Skip this section unless you already have answers to replay. Replay uses the saved text and never asks an AI for new answers.");
    r.append(help("Where do I paste each answer?","Use No skill for replies without the skill, Original skill for the unchanged version and My prompt for your edited version. Older results call these Disabled, Current and Candidate. "+
      (draft.kind==="claim" ? "Choose the answer the AI gave, even if it was wrong, and paste its reason. T means True, F means False and U means Not enough evidence. " : "Paste the full reply for each question. ")+
      "Leave missing replies blank. If you change the questions, make sure the replies still match."));
    if (synthetic) r.append(el("p","The template includes invented answers. Clear them before adding your own.","message","testExampleWarning"));
    const bar = group("row spread");
    bar.append(el("span",null,"tag","testReplyCount"),button("testBlankReplies","Clear all replies",() => {
      if (!confirm("Clear replies for all three versions in this draft?")) return;
      draft.replies = blankReplies();
      $("testExampleWarning")?.remove();
      renderReplies();
      mark();
    }));
    r.append(bar,group("te-stack","testReplies"));
    renderReplies();
  }

  function invalid(id,text) {
    const input = $(id);
    status(text,true);
    const details = input.closest("details");
    if (details) details.open = true;
    input.focus();
    input.setCustomValidity(text);
    input.reportValidity();
    input.setCustomValidity("");
    return false;
  }
  function valid() {
    const c = draft.case;
    if (!/^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/.test(c.id)) return invalid("testId","Use 1–64 letters, digits, underscores or hyphens. Avoid a leading hyphen.");
    if (revision === null && ids().has(c.id.toLowerCase())) return invalid("testId","This ID is taken. Choose another ID to keep the original.");
    for (const input of $("testFields").querySelectorAll("[required]")) {
      if (!input.value.trim()) return invalid(input.id,"Fill in "+input.parentElement.firstChild.textContent.toLowerCase()+".");
    }
    if (draft.kind === "dialogue") {
      if (!c.controls.length || new Set(c.controls).size !== c.controls.length) return invalid("testControls","List each thing to watch for once, on its own line.");
      const seen = new Set();
      for (const [key,prompt] of Object.entries(c.prompts)) {
        const v = prompt.trim().toLowerCase();
        if (seen.has(v)) return invalid("testPrompt-"+key,"Use a different prompt for each stage.");
        seen.add(v);
      }
    } else {
      if (c.pro.trim().toLowerCase() === c.con.trim().toLowerCase()) return invalid("testCon","Use opposite preferences.");
      for (const [arm,title] of Object.entries(arms)) for (const stage of stages()) {
        const answer = draft.replies[arm][stage];
        if (answer == null || typeof answer === "string") continue;
        const id = "testReply-"+arm+"-"+stage;
        const context = title+" · "+stageName(stage)+". ";
        if (!answer.label) return invalid(id+"-label",context+"Choose the AI’s answer or clear the reason.");
        if (!answer.why.trim()) return invalid(id+"-why",context+"Paste the AI’s reason or choose No reply.");
      }
    }
    return true;
  }
  async function save(go) {
    if (saving || !valid()) return;
    saving = $("testForm").disabled = true;
    status("Saving…");
    let result;
    try {
      result = await window.studio.post("/api/test",{doc:clone(draft),rev:revision});
      load(result.doc,result.rev);
      status("Saved "+result.doc.case.id+".");
    } catch (err) {
      status(err.message,true);
      return;
    } finally {
      saving = $("testForm").disabled = false;
    }
    try {
      await window.studio.savedTest(result,go);
      lists();
    } catch (err) { status("Saved. "+err.message,true); }
  }
  function init() {
    if (mounted) return reload();
    mounted = true;
    const style = el("style",[
      "#testsPanel #testForm{border:0;padding:0;margin:0;min-width:0}",
      "#testsPanel .te-stack,#testsPanel .te-pair,#testsPanel .te-answer{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}",
      "#testsPanel label,#testsPanel details,#testsPanel select{min-width:0;max-width:100%}",
      "#testsPanel textarea{resize:vertical;line-height:1.45}#testsPanel input:read-only:not([type=checkbox]){background:#edf2ef}",
      "#testsPanel .te-check{display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer}",
      "#testsPanel .te-check input{margin:0;width:21px;height:21px;min-height:0}",
      "#testsPanel .te-arm{border:1px solid var(--line);border-radius:8px;padding:0 12px}",
      "#testsPanel summary{padding:12px 0}#testsPanel .te-stage{padding:12px 0;border-top:1px solid var(--line)}",
      "#testsPanel .te-source{border-top:1px solid var(--line)}#testsPanel pre{white-space:pre-wrap}",
      "#testsPanel button{min-height:44px}#testsPanel .te-buttons button{flex:1 1 auto}",
      "#testsPanel .te-save{position:sticky;bottom:0;z-index:2;background:#fff;margin:0;padding:10px 12px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -4px 18px #12383012}",
      "#testsPanel .te-save p:empty{display:none}#testsPanel .te-error{color:var(--rust);font-weight:600}",
      "#testsPanel input,#testsPanel select,#testsPanel textarea{scroll-margin-block:80px 155px}",
      "@media(min-width:720px){#testsPanel .te-pair{grid-template-columns:repeat(2,minmax(0,1fr))}#testsPanel .te-answer{grid-template-columns:230px minmax(0,1fr)}}"
    ].join("\n"));
    const form = el("fieldset",null,null,"testForm");
    const head = group("panel te-stack"), title = group("row spread"), tags = group("row");
    tags.append(el("span",null,"tag diff","testKind"),el("span",null,"tag","testState"));
    title.append(el("h2","Personal tests"),tags);
    const buttons = group("row te-buttons");
    buttons.append(button("testNewClaim","New claim check",() => create("claim")),button("testNewDialogue","New open-ended test",() => create("dialogue")));
    head.append(title,note("Choose a claim check for a statement with a correct answer. Choose open-ended to read and compare replies yourself. Both start with an example you can edit."),buttons);
    const picker = el("label","Edit a personal test"), saved = el("select",null,null,"testPersonal");
    saved.onchange = () => { if (!saved.value || !select(saved.value)) lists(); };
    picker.append(saved);
    const drawer = el("details",null,"te-source","testLibraryPanel");
    drawer.append(el("summary","Copy a library test"));
    const body = group();
    const searchLabel = el("label","Search by topic or ID"), search = el("input",null,null,"testFind");
    search.type = "search";
    search.oninput = library;
    searchLabel.append(search);
    const source = el("label","Library test");
    source.append(el("select",null,null,"testLibrary"));
    body.append(searchLabel,source,button("testCopy","Copy as a new test",copyLibrary),note("A copy has a new ID and empty replies. The library stays unchanged."));
    drawer.append(body);
    head.append(picker,drawer);
    const footer = group("panel te-stack te-save"), actions = group("row te-buttons"), message = note("");
    message.id = "testStatus";
    message.setAttribute("role","status");
    actions.append(button("testRevert","Reset",() => { if (maySwitch()) load(initial,revision,synthetic); }),
      button("testSave","Save",() => save(false)),button("testSaveRun","Save & go to run",() => save(true),"primary"));
    footer.append(message,actions);
    form.append(head,group("te-fields","testFields"),footer);
    $("testsPanel").replaceChildren(style,form);
    create("claim");
  }
  window.testEditor = {init,dirty:() => changed || saving,reload,select,openDraft};
})();
