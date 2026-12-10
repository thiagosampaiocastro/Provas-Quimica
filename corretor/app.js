'use strict';
/* Corretor de Provas: correção de cartões pelo celular. Dados só no aparelho (localStorage). */
const VERSAO_APP = '1.2.0';
const K = 'corretor-provas.v1';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const { L, esc } = OMR;
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = x => (+x).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const agora = () => new Date().toISOString();
const dataBR = iso => { const d = new Date(iso); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const NATIVO = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const plugin = n => NATIVO ? (window.Capacitor.Plugins && window.Capacitor.Plugins[n]) || (window.Capacitor.registerPlugin && window.Capacitor.registerPlugin(n)) : null;

/* ---------- estado ---------- */
/* db.provas[pid] = {pid, nome, turma, origem:'site'|'app', layout:'v1'|'v2', at, vers:[{key, v, h, rows:[{q,lab,opts,ans,pts,L,anul}], ed}]}
   db.res = [{id, pid, key, v, aluno, turma, marks:[k | null | -1], via, at}] */
let db = { provas: {}, res: [], cur: null, turma: '', vsel: 'auto' };
try { const d = JSON.parse(localStorage.getItem(K)); if (d && d.provas) db = { ...db, ...d }; } catch (e) { }
const save = () => { try { localStorage.setItem(K, JSON.stringify(db)); } catch (e) { toast('Sem espaço para salvar no aparelho'); } };

function toast(t, ms = 2600) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms); }

const provaAtual = () => db.provas[db.cur] || null;
const provasOrdenadas = () => Object.values(db.provas).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
/* a última variante de cada letra é a que vale para editar e imprimir */
function versoes(p) { const m = new Map(); for (const e of p.vers) m.set(e.v, e); return [...m.values()].sort((a, b) => a.v.localeCompare(b.v)); }
const verLabel = v => v ? 'Versão ' + v : 'Única';

/* ---------- nota ---------- */
function corrige(rows, marks) {
  let nota = 0, max = 0, ok = 0;
  const st = rows.map((r, i) => {
    max += +r.pts || 0; const m = marks[i];
    let s = m === null || m === undefined ? 'branco' : m === -1 ? 'dupla' : (!r.anul && r.ans < 0) ? 'sem gabarito' : (r.anul || m === r.ans) ? 'certa' : 'errada';
    if (r.anul) s = 'anulada';
    if (s === 'certa' || s === 'anulada') { nota += +r.pts || 0; ok++; }
    return s;
  });
  return { nota: Math.round(nota * 100) / 100, max: Math.round(max * 100) / 100, ok, n: rows.length, st };
}
const entradaDe = (p, key) => p && p.vers.find(e => e.key === key);

/* ---------- navegação ---------- */
let viewAtual = 'corrigir';
function go(v) {
  viewAtual = v;
  $$('.view').forEach(s => s.hidden = s.id !== 'v-' + v);
  $$('.tabbar button').forEach(b => b.toggleAttribute('aria-current', b.dataset.go === v));
  render(); scrollTo(0, 0);
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); }
  const a = e.target.closest('[data-act=nova]'); if (a) abrirNova();
});

function render() {
  renderTopo();
  if (viewAtual === 'corrigir') renderCorrigir();
  if (viewAtual === 'gabarito') renderGabarito();
  if (viewAtual === 'notas') renderNotas();
  if (viewAtual === 'cartao') renderCartao();
  if (viewAtual === 'dados') renderDados();
}

function renderTopo() {
  const ps = provasOrdenadas(), sel = $('#prova');
  if (!db.provas[db.cur]) db.cur = ps[0] ? ps[0].pid : null;
  sel.innerHTML = ps.length ? ps.map(p => `<option value="${esc(p.pid)}">${esc(p.nome)}${p.turma ? ' · ' + esc(p.turma) : ''}</option>`).join('') : '<option value="">Nenhuma prova</option>';
  sel.value = db.cur || ''; sel.disabled = !ps.length;
}
$('#prova').onchange = e => { db.cur = e.target.value; db.vsel = 'auto'; save(); render(); };
$('#novaProva').onclick = () => abrirNova();

/* ---------- CORRIGIR ---------- */
function renderCorrigir() {
  const p = provaAtual();
  $('#semProva').hidden = !!p;
  $('#gabIncompleto').hidden = !p || !versoes(p).some(e => e.rows.some(r => r.ans < 0 && !r.anul));
  $('#turma').value = db.turma || '';
  $('#turmas').innerHTML = [...new Set(db.res.map(r => r.turma).filter(Boolean).concat(Object.values(db.provas).map(p => p.turma).filter(Boolean)))].map(t => `<option value="${esc(t)}">`).join('');
  const vs = p ? versoes(p) : [];
  $('#versao').innerHTML = `<option value="auto">Pelo QR</option>` + vs.map(e => `<option value="${esc(e.v)}">${esc(verLabel(e.v))}</option>`).join('');
  $('#versao').value = vs.some(e => e.v === db.vsel) ? db.vsel : 'auto';
}
$('#turma').oninput = e => { db.turma = e.target.value.trim(); save(); };
$('#versao').onchange = e => { db.vsel = e.target.value; save(); };

/* leitura de uma imagem (vídeo, foto) */
function paraCanvas(src, sw, sh) {
  const cv = $('#cv'), s = Math.min(1, 1600 / Math.max(sw, sh));
  cv.width = Math.round(sw * s); cv.height = Math.round(sh * s);
  cv.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, cv.width, cv.height);
  return cv;
}
/* devolve {p, e, marks, meas} ou {err} */
function lerCanvas(cv) {
  const qr = OMR.findQR(cv);
  let p = null, e = null;
  if (qr) {
    const q = OMR.parseQR(qr.data);
    if (!q) return { err: 'Este QR code não é de um cartão do Elaborador de provas.' };
    p = db.provas[q.pid];
    if (!p) return { err: 'Esta prova ainda não está no app. Importe os gabaritos do site (aba Dados) e leia de novo.', semProva: true };
    e = p.vers.find(x => x.v === q.v && x.h === q.h);
    if (!e) { const ult = versoes(p).find(x => x.v === q.v); if (ult && ult.h0 === q.h) e = ult; }
    if (!e) return { err: `O gabarito da ${verLabel(q.v).toLowerCase()} desta prova mudou depois que o cartão foi impresso. Importe o banco atualizado do site.` };
  } else {
    p = provaAtual();
    if (db.vsel === 'auto' || !p) return { err: 'Não encontrei o QR code. Aproxime o celular, evite reflexo, ou escolha a versão acima para ler sem QR.' };
    e = versoes(p).find(x => x.v === db.vsel);
    if (!e) return { err: 'Versão não encontrada.' };
  }
  const r = OMR.readMarks(cv, e.rows, qr, p.layout);
  if (r.err) return { err: r.err };
  return { p, e, marks: r.marks, meas: r.meas, nomeImg: r.nomeImg, qr: !!qr };
}

/* câmera */
let stream = null, loop = null, ocupado = false, pausado = false;
$('#camOn').onclick = async () => {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Câmera indisponível. Use “Fotografar”.'); return; }
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); }
  catch (e) { toast('Sem acesso à câmera. Permita a câmera para o app nas configurações, ou use “Fotografar”.', 4500); return; }
  const vd = $('#vid'); vd.srcObject = stream; await vd.play().catch(() => { });
  try { const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities ? tr.getCapabilities() : {}; if (cap.focusMode && cap.focusMode.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) { }
  $('#camView').hidden = false; pausado = false; $('#camMsg').textContent = 'Enquadre o cartão inteiro';
  clearInterval(loop); loop = setInterval(quadro, 450);
};
async function quadro() {
  if (ocupado || pausado) return; const vd = $('#vid'); if (!vd.videoWidth) return;
  ocupado = true;
  try {
    const cv = paraCanvas(vd, vd.videoWidth, vd.videoHeight), r = lerCanvas(cv);
    if (r.err) $('#camMsg').textContent = r.err;
    else { pausado = true; if (navigator.vibrate) navigator.vibrate(60); OMR.drawMarks(cv, r.e.rows, r.marks, r.meas); abrirRevisao({ pid: r.p.pid, key: r.e.key, marks: r.marks, nomeImg: r.nomeImg, img: cv.toDataURL('image/jpeg', .8), via: 'câmera' }); }
  } catch (e) { $('#camMsg').textContent = 'Falha na leitura: ' + (e.message || e); }
  ocupado = false;
}
function fecharCamera() { clearInterval(loop); loop = null; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; $('#camView').hidden = true; }
$('#camOff').onclick = fecharCamera;

/* foto */
$('#fotoTirar').onclick = () => $('#fileCam').click();
$('#fotoEscolher').onclick = () => $('#fileGal').click();
for (const id of ['#fileCam', '#fileGal']) $(id).onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const im = new Image();
  im.onload = () => {
    URL.revokeObjectURL(im.src);
    const cv = paraCanvas(im, im.naturalWidth, im.naturalHeight), r = lerCanvas(cv);
    if (r.err) { toast(r.err, 5000); return; }
    OMR.drawMarks(cv, r.e.rows, r.marks, r.meas);
    abrirRevisao({ pid: r.p.pid, key: r.e.key, marks: r.marks, nomeImg: r.nomeImg, img: cv.toDataURL('image/jpeg', .8), via: 'foto' });
  };
  im.onerror = () => toast('Não consegui abrir esta imagem.');
  im.src = URL.createObjectURL(f);
};

/* à mão */
$('#aMao').onclick = () => {
  const p = provaAtual(); if (!p) { toast('Crie ou importe uma prova primeiro.'); return; }
  const vs = versoes(p); if (!vs.length) { toast('Esta prova não tem gabarito.'); return; }
  const e = vs.find(x => x.v === db.vsel) || vs[0];
  abrirRevisao({ pid: p.pid, key: e.key, marks: e.rows.map(() => null), via: 'à mão', escolherVersao: true });
};

/* ---------- revisão de uma folha (nova ou salva) ---------- */
let rv = null;
function abrirRevisao(o) {
  rv = { turma: db.turma, aluno: '', ...o, marks: o.marks.slice() };
  desenhaRevisao(); const d = $('#rev'); if (!d.open) d.showModal();
  setTimeout(() => { const a = $('#rvAluno'); if (a && !rv.id) a.focus(); }, 80);
}
function desenhaRevisao() {
  const p = db.provas[rv.pid], e = entradaDe(p, rv.key), c = corrige(e.rows, rv.marks);
  const alunosTurma = [...new Set(db.res.filter(r => r.pid === rv.pid && (!rv.turma || r.turma === rv.turma)).map(r => r.aluno).filter(Boolean))];
  const dup = !rv.id && rv.aluno && db.res.find(r => r.pid === rv.pid && (r.aluno || '').toLowerCase() === rv.aluno.toLowerCase() && (r.turma || '') === (rv.turma || ''));
  const vs = versoes(p);
  $('#revBody').innerHTML = `
    <div class="hd"><div><h2>${esc(p.nome)}</h2><div class="hint">${esc(verLabel(e.v))} · ${esc(rv.via || '')}${rv.id ? ' · salvo' : ''}</div></div><button class="btn sm" value="x" formnovalidate>Fechar</button></div>
    <div class="score">${fmt(c.nota)} <small>de ${fmt(c.max)} · ${c.ok} de ${c.n} certas</small></div>
    ${rv.escolherVersao && vs.length > 1 ? `<div class="seg" role="group" aria-label="Versão">${vs.map(x => `<button type="button" data-rvv="${esc(x.key)}" aria-pressed="${x.key === rv.key}">${esc(x.v || 'Única')}</button>`).join('')}</div>` : ''}
    ${rv.nomeImg ? `<img class="nomeimg" src="${rv.nomeImg}" alt="Nome escrito no cartão">` : ''}
    ${rv.img ? `<details${rv.id ? '' : ' open'}><summary class="hint">Foto do cartão</summary><img class="shot" src="${rv.img}" alt="Cartão lido, com as marcações destacadas"></details>` : ''}
    <div class="grid2">
      <div><label for="rvAluno">Aluno ${rv.nomeImg ? '(opcional)' : ''}</label><input id="rvAluno" list="rvAlunos" value="${esc(rv.aluno)}" placeholder="${rv.nomeImg ? 'Pode digitar depois' : 'Nome ou matrícula'}" autocomplete="off"><datalist id="rvAlunos">${alunosTurma.map(a => `<option value="${esc(a)}">`).join('')}</datalist></div>
      <div><label for="rvTurma">Turma</label><input id="rvTurma" value="${esc(rv.turma || '')}" placeholder="Turma" autocomplete="off"></div>
    </div>
    <p class="hint" id="rvDup" style="color:var(--yel)" ${dup ? '' : 'hidden'}>${dup ? `Já existe uma nota de ${esc(dup.aluno)} nesta prova; salvar substitui a anterior.` : ''}</p>
    <p class="hint">Toque numa letra para corrigir a leitura. Toque de novo para deixar em branco. O contorno verde é o gabarito.</p>
    <div class="rows">${e.rows.map((r, i) => {
      const m = rv.marks[i], s = c.st[i];
      return `<div class="row st-${s.replace(' ', '-')}"><span class="n">${esc(r.lab)}</span><div class="opts">${r.L.split('').slice(0, r.opts).map((l, k) => `<button type="button" data-rm="${i}.${k}" class="${m === k || (m === -1 && false) ? 'on' : ''} ${k === r.ans && !r.anul ? 'key' : ''} ${m === k && s === 'errada' ? 'bad' : ''}" aria-pressed="${m === k}">${l}</button>`).join('')}</div><span class="tag ${s.split(' ')[0]}">${s === 'dupla' ? '2 marcas' : s === 'sem gabarito' ? 's/ gab.' : s}</span></div>`;
    }).join('')}</div>
    <div class="foot">${rv.id ? `<button type="button" class="btn danger" id="rvDel">Excluir</button>` : `<button type="button" class="btn" id="rvDesc">Descartar</button>`}<button type="button" class="btn pri" id="rvSave">${rv.id ? 'Salvar alterações' : dup ? 'Substituir nota' : 'Salvar nota'}</button></div>`;
  $('#rvAluno').oninput = ev => { rv.aluno = ev.target.value; };
  const avisaDup = () => {
    if (rv.id) return; const a = rv.aluno.trim().toLowerCase(), d = a && db.res.find(r => r.pid === rv.pid && (r.aluno || '').toLowerCase() === a && (r.turma || '') === (rv.turma || ''));
    $('#rvDup').hidden = !d; $('#rvDup').textContent = d ? `Já existe uma nota de ${d.aluno} nesta prova; salvar substitui a anterior.` : ''; $('#rvSave').textContent = d ? 'Substituir nota' : 'Salvar nota';
  };
  $('#rvAluno').onchange = avisaDup; $('#rvTurma').onchange = avisaDup;
  $('#rvTurma').oninput = ev => { rv.turma = ev.target.value.trim(); };
  $$('[data-rvv]').forEach(b => b.onclick = () => { const ne = entradaDe(p, b.dataset.rvv); rv.key = ne.key; rv.marks = ne.rows.map((_, i) => rv.marks[i] ?? null).slice(0, ne.rows.length); desenhaRevisao(); });
  $$('[data-rm]').forEach(b => b.onclick = () => { const [i, k] = b.dataset.rm.split('.').map(Number); rv.marks[i] = rv.marks[i] === k ? null : k; const y = b.getBoundingClientRect().top; desenhaRevisao(); const nb = $(`[data-rm="${i}.${k}"]`); if (nb) $('#rev').scrollTop += nb.getBoundingClientRect().top - y; });
  const del = $('#rvDel'); if (del) del.onclick = () => { if (del.dataset.c) { db.res = db.res.filter(r => r.id !== rv.id); save(); fecharRevisao(); toast('Nota excluída'); render(); } else { del.dataset.c = 1; del.textContent = 'Confirmar exclusão'; } };
  const des = $('#rvDesc'); if (des) des.onclick = () => fecharRevisao();
  $('#rvSave').onclick = () => {
    rv.aluno = $('#rvAluno').value.trim(); rv.turma = $('#rvTurma').value.trim();
    if (!rv.aluno && !rv.nomeImg) { $('#rvAluno').focus(); toast('Informe o nome do aluno'); return; }
    const reg = { id: rv.id || uid(), pid: rv.pid, key: rv.key, v: entradaDe(p, rv.key).v, aluno: rv.aluno, turma: rv.turma, marks: rv.marks, via: rv.via, at: rv.at || agora() };
    if (rv.nomeImg) reg.nomeImg = rv.nomeImg;
    if (rv.id) db.res = db.res.map(r => r.id === rv.id ? reg : r);
    else { if (reg.aluno) db.res = db.res.filter(r => !(r.pid === reg.pid && r.aluno && r.aluno.toLowerCase() === reg.aluno.toLowerCase() && (r.turma || '') === (reg.turma || ''))); db.res.unshift(reg); }
    if (rv.turma) db.turma = rv.turma;
    save(); toast(`${reg.aluno || 'Nota salva'}: ${fmt(c.nota)} de ${fmt(c.max)}`); fecharRevisao(); render();
  };
}
function fecharRevisao() { const d = $('#rev'); if (d.open) d.close(); }
$('#rev').addEventListener('close', () => { rv = null; if (stream) { pausado = false; $('#camMsg').textContent = 'Pronto para o próximo cartão'; } });

/* ---------- GABARITO ---------- */
let gabVer = null, gabModo = 'original';
/* questões da prova original: agrupa as linhas de todas as versões pela questão do banco (qid) e item V/F (vi) */
function gruposOriginais(p) {
  const vs = versoes(p); if (vs.length < 2 || !vs.every(e => e.rows.every(r => r.qid != null))) return null;
  const G = new Map();
  for (const e of vs) for (const r of e.rows) { const k = r.qid + '|' + (r.vi ?? ''); if (!G.has(k)) G.set(k, { qid: r.qid, qo: r.qo, vi: r.vi, opts: r.opts, L: r.L, its: [] }); G.get(k).its.push({ e, r }); }
  const gs = [...G.values()].sort((a, b) => (a.qo - b.qo) || ((a.vi ?? 0) - (b.vi ?? 0)));
  for (const g of gs) { g.lab = g.qo + (g.vi != null ? '.' + (g.vi + 1) : ''); const f = g.its[0].r; g.ans = f.ans < 0 ? -1 : f.perm ? f.perm[f.ans] : f.ans; g.anul = g.its.every(x => x.r.anul); g.pts = f.pts; g.orig = g.vi != null ? 'VF' : L.slice(0, g.opts); }
  return gs;
}
function renderGabarito() {
  const p = provaAtual(), box = $('#gabBox');
  if (!p) { box.innerHTML = `<div class="empty"><p>Nenhuma prova.</p><button class="btn pri" data-act="nova">Criar prova</button></div>`; return; }
  const vs = versoes(p); if (!vs.some(e => e.key === gabVer)) gabVer = vs[0] ? vs[0].key : null;
  const e = entradaDe(p, gabVer), nRes = db.res.filter(r => r.pid === p.pid).length;
  const grupos = gruposOriginais(p); if (!grupos && gabModo === 'original') gabModo = 'versao';
  box.innerHTML = `
    <div class="card">
      <div class="grid2"><div><label for="gNome">Nome da prova</label><input id="gNome" value="${esc(p.nome)}"></div><div><label for="gTurma">Turma</label><input id="gTurma" value="${esc(p.turma || '')}"></div></div>
      <p class="hint" style="margin:8px 0 0">${p.origem === 'site' ? 'Importada do site.' : 'Criada no app.'} ${nRes ? nRes + ' notas salvas; elas são recalculadas quando o gabarito muda.' : ''}</p>
    </div>
    ${grupos ? `<div class="seg" role="group" aria-label="Modo"><button data-gm="original" aria-pressed="${gabModo === 'original'}">Todas as versões</button><button data-gm="versao" aria-pressed="${gabModo === 'versao'}">Uma versão</button></div>` : ''}
    ${grupos && gabModo === 'original' ? blocoOriginal(grupos) : `<div class="seg" role="group" aria-label="Versão">${vs.map(x => `<button data-gv="${esc(x.key)}" aria-pressed="${x.key === gabVer}">${esc(x.v || 'Única')}</button>`).join('')}${p.origem === 'app' && vs.length < 8 ? `<button id="gAddV" aria-label="Adicionar versão">+ versão</button>` : ''}</div>
    ${e ? `
    <div class="card" style="padding:10px">
      <div class="inline" style="justify-content:space-between;flex-wrap:wrap"><b>${esc(verLabel(e.v))}</b><span class="hint">${e.rows.length} itens · ${fmt(e.rows.reduce((s, r) => s + (+r.pts || 0), 0))} pontos</span></div>
      <p class="hint">Toque na letra certa. “Anular” dá o ponto a todos.</p>
      <div class="rows">${e.rows.map((r, i) => `<div class="row ${r.anul ? 'anul' : ''}"><span class="n">${esc(r.lab)}</span><div class="opts">${r.L.split('').slice(0, r.opts).map((l, k) => `<button data-ga="${i}.${k}" class="${r.ans === k ? 'on key' : ''}" aria-pressed="${r.ans === k}">${l}</button>`).join('')}</div>
        <div class="side"><input class="pts" type="text" inputmode="decimal" value="${esc(fmt(r.pts))}" data-gp="${i}" aria-label="Pontos do item ${esc(r.lab)}"><label><input type="checkbox" data-gx="${i}" ${r.anul ? 'checked' : ''}>Anular</label></div></div>`).join('')}</div>
      <div class="btns">
        <span class="inline" style="margin:0;gap:6px"><input id="gVal" type="text" inputmode="decimal" placeholder="pontos" style="width:96px;min-height:38px" aria-label="Pontos por questão"><button class="btn sm" id="gValOk">Mesmo valor para todas</button></span>
        <button class="btn sm" id="gDist">Dividir um total</button>
        ${p.origem === 'app' ? `<button class="btn sm" id="gAddQ">+ questão</button><button class="btn sm" id="gRmQ" ${e.rows.length < 2 ? 'disabled' : ''}>− última</button><button class="btn sm" id="gOpts">Alternativas: ${e.rows[0] ? e.rows[0].opts : 5}</button>` : ''}
      </div>
      ${p.origem === 'site' ? '<p class="hint">Na prova do site dá para trocar a resposta, os pontos e anular itens. O número de questões e de alternativas segue o cartão impresso.</p>' : ''}
    </div>` : '<p class="empty">Sem versões.</p>'}`}
    <div class="btns"><button class="btn danger" id="gDel">Excluir prova</button></div>`;
  $('#gNome').onchange = ev => { p.nome = ev.target.value.trim() || 'Prova'; p.edNome = true; save(); renderTopo(); };
  $('#gTurma').onchange = ev => { p.turma = ev.target.value.trim(); save(); renderTopo(); };
  $$('[data-gv]').forEach(b => b.onclick = () => { gabVer = b.dataset.gv; renderGabarito(); });
  $$('[data-gm]').forEach(b => b.onclick = () => { gabModo = b.dataset.gm; renderGabarito(); });
  if (grupos && gabModo === 'original') {
    const tudo = () => { for (const x of vs) x.ed = true; save(); renderGabarito(); };
    $$('[data-oa]').forEach(b => b.onclick = () => { const [gi, j] = b.dataset.oa.split('.').map(Number), g = grupos[gi], novo = g.ans === j ? -1 : j; for (const { r } of g.its) r.ans = novo < 0 ? -1 : r.perm ? r.perm.indexOf(novo) : novo; const y = b.getBoundingClientRect().top; tudo(); const nb = $(`[data-oa="${gi}.${j}"]`); if (nb) scrollBy(0, nb.getBoundingClientRect().top - y); });
    $$('[data-ox]').forEach(cb => cb.onchange = () => { for (const { r } of grupos[+cb.dataset.ox].its) r.anul = cb.checked; tudo(); toast(cb.checked ? 'Anulada em todas as versões' : 'Anulação desfeita'); });
    $$('[data-op]').forEach(inp => inp.onchange = () => { const v = parseFloat(String(inp.value).replace(',', '.')); for (const { r } of grupos[+inp.dataset.op].its) r.pts = isFinite(v) && v >= 0 ? v : 0; tudo(); });
  }
  const mexeu = () => { e.ed = true; p.at = p.at || agora(); save(); };
  $$('[data-ga]').forEach(b => b.onclick = () => { const [i, k] = b.dataset.ga.split('.').map(Number); e.rows[i].ans = e.rows[i].ans === k ? -1 : k; mexeu(); const y = b.getBoundingClientRect().top; renderGabarito(); const nb = $(`[data-ga="${i}.${k}"]`); if (nb) scrollBy(0, nb.getBoundingClientRect().top - y); });
  $$('[data-gp]').forEach(inp => inp.onchange = () => { const v = parseFloat(String(inp.value).replace(',', '.')); e.rows[+inp.dataset.gp].pts = isFinite(v) && v >= 0 ? v : 0; mexeu(); renderGabarito(); });
  $$('[data-gx]').forEach(cb => cb.onchange = () => { e.rows[+cb.dataset.gx].anul = cb.checked; mexeu(); renderGabarito(); });
  if (e && $('#gValOk')) $('#gValOk').onclick = () => {
    const v = parseFloat(String($('#gVal').value).replace(',', '.')); if (!(v >= 0)) { $('#gVal').focus(); return; }
    const qs = [...new Set(e.rows.map(r => r.q))];
    for (const q of qs) { const its = e.rows.filter(r => r.q === q); its.forEach(r => r.pts = Math.round(v / its.length * 1000) / 1000); }
    mexeu(); renderGabarito(); toast('Cada questão vale ' + fmt(v) + (vs.length > 1 ? ' nesta versão' : ''));
  };
  if (e && $('#gDist')) $('#gDist').onclick = () => {
    const tot = prompt('Valor total da prova (os pontos serão divididos igualmente entre as questões):', fmt(e.rows.reduce((s, r) => s + (+r.pts || 0), 0)));
    if (tot === null) return; const T = parseFloat(String(tot).replace(',', '.')); if (!(T > 0)) return;
    /* itens V/F de uma mesma questão dividem o valor dela */
    const qs = [...new Set(e.rows.map(r => r.q))], pq = T / qs.length;
    for (const q of qs) { const its = e.rows.filter(r => r.q === q); its.forEach(r => r.pts = Math.round(pq / its.length * 1000) / 1000); }
    mexeu(); renderGabarito();
  };
  const addQ = $('#gAddQ'); if (addQ) addQ.onclick = () => { const o = e.rows.at(-1) || { opts: 5, pts: 1 }, n = e.rows.length + 1; e.rows.push({ q: n, lab: String(n), opts: o.opts, ans: -1, pts: o.pts, L: L.slice(0, o.opts) }); mexeu(); renderGabarito(); };
  const rmQ = $('#gRmQ'); if (rmQ) rmQ.onclick = () => { e.rows.pop(); mexeu(); renderGabarito(); };
  const op = $('#gOpts'); if (op) op.onclick = () => { const n = e.rows[0] ? e.rows[0].opts : 5, nx = n >= 5 ? 2 : n + 1; e.rows.forEach(r => { r.opts = nx; r.L = L.slice(0, nx); if (r.ans >= nx) r.ans = -1; }); mexeu(); renderGabarito(); };
  const av = $('#gAddV'); if (av) av.onclick = () => { const usadas = vs.map(x => x.v), nv = 'ABCDEFGH'.split('').find(l => !usadas.includes(l)); const base = e || vs[0]; const ne = { key: nv + '.' + uid().slice(0, 6), v: nv, h: null, rows: base.rows.map(r => ({ ...r, ans: -1, anul: false })), ed: true }; ne.h = ne.key.split('.')[1]; if (vs.length === 1 && !vs[0].v) { vs[0].v = 'A'; } p.vers.push(ne); gabVer = ne.key; save(); renderGabarito(); };
  $('#gDel').onclick = ev => {
    const b = ev.currentTarget; if (!b.dataset.c) { b.dataset.c = 1; b.textContent = nRes ? `Confirmar: apagar prova e ${nRes} notas` : 'Confirmar exclusão'; return; }
    delete db.provas[p.pid]; db.res = db.res.filter(r => r.pid !== p.pid); db.cur = null; save(); toast('Prova excluída'); render();
  };
}

function blocoOriginal(gs) {
  const vers = [...new Set(gs.flatMap(g => g.its.map(x => x.e.v)))].sort();
  return `<div class="card" style="padding:10px">
    <p class="hint">Numeração e letras da prova original, sem embaralhar. Trocar a resposta, os pontos ou anular aqui vale para todas as versões (${vers.join(', ')}), e as notas são recalculadas.</p>
    <div class="rows">${gs.map((g, gi) => `<div class="row ${g.anul ? 'anul' : ''}"><span class="n">${esc(g.lab)}</span><div><div class="opts">${g.orig.split('').map((l, j) => `<button data-oa="${gi}.${j}" class="${g.ans === j ? 'on key' : ''}" aria-pressed="${g.ans === j}">${l}</button>`).join('')}</div>
      <div class="hint" style="font-size:12px;margin-top:3px">${g.its.map(x => `${esc(x.e.v)}: ${esc(x.r.lab)}${x.r.ans >= 0 && !x.r.anul ? ' ' + x.r.L[x.r.ans] : ''}`).join(' · ')}</div></div>
      <div class="side"><input class="pts" type="text" inputmode="decimal" value="${esc(fmt(g.pts))}" data-op="${gi}" aria-label="Pontos da questão ${esc(g.lab)}"><label><input type="checkbox" data-ox="${gi}" ${g.anul ? 'checked' : ''}>Anular</label></div></div>`).join('')}</div></div>`;
}

/* nova prova */
function abrirNova() {
  $('#novaBody').innerHTML = `<div class="hd"><h2>Nova prova</h2><button class="btn sm" value="x" formnovalidate>Fechar</button></div>
    <div><label for="nNome">Nome</label><input id="nNome" required placeholder="ex.: Química III · 1º bimestre"></div>
    <div class="grid2"><div><label for="nTurma">Turma</label><input id="nTurma" value="${esc(db.turma || '')}"></div><div><label for="nQ">Questões</label><input id="nQ" type="number" inputmode="numeric" min="1" max="120" value="10"></div></div>
    <div class="grid2"><div><label for="nAlt">Alternativas</label><select id="nAlt"><option>2</option><option>3</option><option>4</option><option selected>5</option></select></div><div><label for="nVer">Versões</label><select id="nVer"><option value="1">Única</option><option value="2">A e B</option><option value="3">A, B, C</option><option value="4">A, B, C, D</option></select></div></div>
    <div><label for="nTot">Valor total</label><input id="nTot" type="text" inputmode="decimal" value="10"></div>
    <p class="hint">Depois de criar, preencha o gabarito de cada versão e imprima os cartões na aba Cartão. Provas montadas no site não precisam ser criadas aqui: importe o banco na aba Dados.</p>
    <div class="foot"><button class="btn" value="x" formnovalidate>Cancelar</button><button type="button" class="btn pri" id="nOk">Criar e preencher gabarito</button></div>`;
  $('#dlgNova').showModal();
  $('#nOk').onclick = () => {
    const nome = $('#nNome').value.trim(); if (!nome) { $('#nNome').focus(); return; }
    const nq = Math.max(1, Math.min(120, parseInt($('#nQ').value) || 10)), na = +$('#nAlt').value, nv = +$('#nVer').value, tot = parseFloat(String($('#nTot').value).replace(',', '.')) || nq;
    const pid = 'app' + uid(), pts = Math.round(tot / nq * 1000) / 1000;
    const vers = Array.from({ length: nv }, (_, i) => { const h = uid().slice(0, 6), v = nv > 1 ? L[i] : ''; return { key: v + '.' + h, v, h, ed: true, rows: Array.from({ length: nq }, (_, j) => ({ q: j + 1, lab: String(j + 1), opts: na, ans: -1, pts, L: L.slice(0, na) })) }; });
    db.provas[pid] = { pid, nome, turma: $('#nTurma').value.trim(), origem: 'app', layout: 'v3', at: agora(), vers };
    db.cur = pid; save(); $('#dlgNova').close(); go('gabarito');
  };
}

/* ---------- NOTAS ---------- */
let notaTurma = '';
function renderNotas() {
  const p = provaAtual(), box = $('#notasBox');
  if (!p) { box.innerHTML = '<p class="empty">Nenhuma prova.</p>'; return; }
  const todas = db.res.filter(r => r.pid === p.pid), turmas = [...new Set(todas.map(r => r.turma || ''))].sort();
  if (notaTurma && !turmas.includes(notaTurma)) notaTurma = '';
  const R = todas.filter(r => !notaTurma || (r.turma || '') === notaTurma).map(r => { const e = entradaDe(p, r.key); return { r, e, c: e ? corrige(e.rows, r.marks) : null }; }).filter(x => x.c)
    .sort((a, b) => (a.r.aluno ? 0 : 1) - (b.r.aluno ? 0 : 1) || (a.r.aluno || '').localeCompare(b.r.aluno || '', 'pt-BR') || (a.r.at || '').localeCompare(b.r.at || ''));
  const ns = R.map(x => x.c.nota).sort((a, b) => a - b), max = R[0] ? R[0].c.max : 0;
  const med = ns.length ? ns.reduce((s, x) => s + x, 0) / ns.length : 0, mediana = ns.length ? (ns.length % 2 ? ns[(ns.length - 1) / 2] : (ns[ns.length / 2 - 1] + ns[ns.length / 2]) / 2) : 0;
  /* acerto por item, em cada versão */
  const porVer = {};
  for (const x of R) { const k = x.e.key; (porVer[k] = porVer[k] || { e: x.e, n: 0, ok: x.e.rows.map(() => 0) }).n++; x.c.st.forEach((s, i) => { if (s === 'certa') porVer[k].ok[i]++; }); }
  box.innerHTML = `
    ${turmas.length > 1 ? `<div class="seg" role="group" aria-label="Turma"><button data-nt="" aria-pressed="${!notaTurma}">Todas</button>${turmas.map(t => `<button data-nt="${esc(t)}" aria-pressed="${t === notaTurma}">${esc(t || 'Sem turma')}</button>`).join('')}</div>` : ''}
    ${R.length ? `
    <div class="stats"><div><b>${R.length}</b><span>cartões</span></div><div><b>${fmt(med)}</b><span>média</span></div><div><b>${fmt(mediana)}</b><span>mediana</span></div><div><b>${fmt(ns.at(-1))}</b><span>maior de ${fmt(max)}</span></div></div>
    <div class="card" style="padding:6px 10px"><table><thead><tr><th>Aluno</th><th>Ver.</th><th class="n">Acertos</th><th class="n">Nota</th></tr></thead><tbody>
      ${R.map(x => `<tr data-rid="${esc(x.r.id)}"><td>${x.r.nomeImg ? `<img class="nomemini" src="${x.r.nomeImg}" alt="Nome escrito">` : ''}${x.r.aluno ? `<div>${esc(x.r.aluno)}</div>` : x.r.nomeImg ? '' : '—'}${!notaTurma && x.r.turma && turmas.length > 1 ? `<br><small class="hint">${esc(x.r.turma)}</small>` : ''}</td><td>${esc(x.r.v || '—')}</td><td class="n">${x.c.ok}/${x.c.n}</td><td class="n"><b>${fmt(x.c.nota)}</b></td></tr>`).join('')}
    </tbody></table></div>
    <div class="btns"><button class="btn pri" id="nPdf">Lista com nomes (PDF)</button><button class="btn" id="nCsv">Planilha (.csv)</button><button class="btn" id="nCopy">Copiar notas</button></div>
    <p class="hint">A lista em PDF traz a imagem do nome escrito no cartão ao lado da nota. Toque numa linha para digitar o nome, se quiser que ele saia na planilha.</p>
    <div class="card"><h2>Acerto por item</h2><p class="hint">Percentual de acerto de cada item. Em vermelho, abaixo de 30%: vale revisar o gabarito ou o conteúdo.</p>
      ${Object.values(porVer).sort((a, b) => a.e.v.localeCompare(b.e.v)).map(pv => `<h3>${esc(verLabel(pv.e.v))} <span class="hint">(${pv.n})</span></h3><div class="items">${pv.e.rows.map((r, i) => { const pc = Math.round(pv.ok[i] / pv.n * 100); return `<span class="${pc < 30 && !r.anul ? 'lo' : ''}">${esc(r.lab)}: ${r.anul ? 'anulada' : pc + '%'}</span>`; }).join('')}</div>`).join('')}
    </div>` : `<p class="empty">Nenhuma nota salva para esta prova${notaTurma ? ' nesta turma' : ''}.</p>`}`;
  $$('[data-nt]').forEach(b => b.onclick = () => { notaTurma = b.dataset.nt; renderNotas(); });
  $$('[data-rid]').forEach(tr => tr.onclick = () => { const r = db.res.find(x => x.id === tr.dataset.rid); abrirRevisao({ ...r, via: r.via, escolherVersao: true }); });
  const pdfN = $('#nPdf'); if (pdfN) pdfN.onclick = () => notasPDF(p, R, notaTurma);
  const csvLinhas = () => {
    const q = s => { s = String(s ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }, n = x => String(x).replace('.', ',');
    const maxItens = Math.max(0, ...R.map(x => x.e.rows.length));
    const cab = ['aluno', 'turma', 'versao', 'nota', 'maximo', 'acertos', 'itens', 'data', ...Array.from({ length: maxItens }, (_, i) => 'item' + (i + 1))];
    return [cab.join(';'), ...R.map(x => [x.r.aluno, x.r.turma, x.r.v, n(x.c.nota), n(x.c.max), x.c.ok, x.c.n, dataBR(x.r.at), ...x.e.rows.map((row, i) => { const m = x.r.marks[i]; return row.lab + '=' + (m === null || m === undefined ? '-' : m === -1 ? '*' : row.L[m]); })].map(q).join(';'))].join('\r\n');
  };
  const nomeArq = () => (p.nome + (notaTurma ? ' ' + notaTurma : '')).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() + '-notas.csv';
  const bc = $('#nCsv'); if (bc) bc.onclick = () => salvarArquivo(nomeArq(), '﻿' + csvLinhas(), 'text/csv');
  const cp = $('#nCopy'); if (cp) cp.onclick = async () => { const t = R.map(x => (x.r.aluno || '') + '\t' + fmt(x.c.nota)).join('\n'); try { await navigator.clipboard.writeText(t); toast('Notas copiadas: cole na planilha ou no diário'); } catch (e) { salvarArquivo(nomeArq().replace('.csv', '.txt'), t, 'text/plain'); } };
}

/* lista de notas em PDF (A4), com o recorte do nome de cada cartão */
async function notasPDF(p, R, turma) {
  try {
    const PW = 1240, PH = 1754, M = 70, LH = 92, cab = 170, porPag = Math.floor((PH - cab - M) / LH), pags = [];
    const carrega = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    for (let i0 = 0; i0 < Math.max(1, R.length); i0 += porPag) {
      const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PW, PH); ctx.fillStyle = '#111';
      ctx.font = 'bold 34px Arial'; ctx.fillText(p.nome, M, 90); ctx.font = '24px Arial'; ctx.fillStyle = '#444';
      ctx.fillText([turma || p.turma, R.length + ' cartões', 'página ' + (pags.length + 1)].filter(Boolean).join(' · '), M, 130);
      ctx.font = 'bold 22px Arial'; ctx.fillText('Nome (como escrito no cartão)', M, cab - 8); ctx.textAlign = 'right'; ctx.fillText('Versão', PW - M - 190, cab - 8); ctx.fillText('Nota', PW - M, cab - 8); ctx.textAlign = 'left';
      for (let j = 0; j < porPag && i0 + j < R.length; j++) {
        const x = R[i0 + j], y = cab + j * LH; ctx.fillStyle = '#ccc'; ctx.fillRect(M, y, PW - 2 * M, 1.5);
        if (x.r.nomeImg) { const im = await carrega(x.r.nomeImg); if (im) { const hh = LH - 16, ww = Math.min(760, im.width * hh / im.height); ctx.drawImage(im, M, y + 8, ww, hh); } }
        ctx.fillStyle = '#111'; ctx.font = '26px Arial';
        if (x.r.aluno) ctx.fillText(x.r.aluno, x.r.nomeImg ? M + 780 - 10 - Math.min(0, 0) : M, y + LH / 2 + 9, x.r.nomeImg ? 200 : 760);
        ctx.textAlign = 'right'; ctx.fillText(x.r.v || '—', PW - M - 190, y + LH / 2 + 9); ctx.font = 'bold 30px Arial'; ctx.fillText(fmt(x.c.nota) + ' / ' + fmt(x.c.max), PW - M, y + LH / 2 + 10); ctx.textAlign = 'left';
      }
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .85)); pags.push({ w: PW, h: PH, jpg: new Uint8Array(await blob.arrayBuffer()) });
      if (!R.length) break;
    }
    salvarArquivo(`notas-${nomeArqProva(p)}${turma ? '-' + turma.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() : ''}.pdf`, pdfDeJpegs(pags), 'application/pdf');
  } catch (err) { toast('Não consegui gerar o PDF: ' + (err.message || err)); }
}

/* ---------- CARTÃO ---------- */
let cartaoVer = null;
/* desenha um cartão (cabeçalho + SVG) num canvas 2D, a partir de y, largura 1000 unidades */
const CAB = 110;
async function desenhaCartao(ctx, p, svg, y) {
  const comNome = p.layout !== 'v3';
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
  const s1 = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement, W = +s1.getAttribute('width'), H = +s1.getAttribute('height');
  ctx.fillStyle = '#111'; ctx.font = 'bold 26px Arial'; ctx.fillText(p.nome + (p.turma ? ' · ' + p.turma : ''), 20, y + 36);
  if (comNome) { ctx.font = '22px Arial'; ctx.fillText('Nome:', 20, y + 86); ctx.fillText('Nº:', 760, y + 86); ctx.fillRect(90, y + 90, 650, 1.5); ctx.fillRect(800, y + 90, 180, 1.5); }
  ctx.drawImage(img, 0, y + CAB, W, H);
  return CAB + H;
}
/* PDF mínimo com uma imagem JPEG por página A4 */
function pdfDeJpegs(paginas) {
  const enc = new TextEncoder(), partes = [], offs = []; let tam = 0;
  const put = x => { const u = typeof x === 'string' ? enc.encode(x) : x; partes.push(u); tam += u.length; };
  const obj = (n, corpo) => { offs[n] = tam; put(`${n} 0 obj\n`); corpo(); put('\nendobj\n'); };
  const np = paginas.length, kids = paginas.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  put('%PDF-1.4\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put(`<< /Type /Pages /Kids [${kids}] /Count ${np} >>`));
  paginas.forEach((pg, i) => {
    const n = 3 + i * 3, cs = `q 595.28 0 0 841.89 0 0 cm /Im0 Do Q`;
    obj(n, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`));
    obj(n + 1, () => put(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(n + 2, () => { put(`<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpg.length} >>\nstream\n`); put(pg.jpg); put('\nendstream'); });
  });
  const nobj = 3 + np * 3, xref = tam;
  put(`xref\n0 ${nobj}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
  put(`trailer\n<< /Size ${nobj} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(partes, { type: 'application/pdf' });
}
const nomeArqProva = p => p.nome.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase();
function renderCartao() {
  const p = provaAtual(), box = $('#cartaoBox');
  if (!p) { box.innerHTML = '<p class="empty">Nenhuma prova.</p>'; return; }
  const vs = versoes(p); if (!vs.some(e => e.key === cartaoVer)) cartaoVer = vs[0] ? vs[0].key : null;
  const e = entradaDe(p, cartaoVer); if (!e) { box.innerHTML = '<p class="empty">Sem versões.</p>'; return; }
  if (p.layout === 'v1') { box.innerHTML = '<p class="empty">Esta prova usa o cartão antigo do site. Para um cartão novo, monte a prova de novo no site.</p>'; return; }
  const svg = OMR.omrSVG(e.rows, vs.length > 1 ? e.v : '', OMR.payload(p.pid, e.v, e.h), p.layout);
  const H = +svg.match(/height="(\d+(?:\.\d+)?)"/)[1], GAP = 60, porFolha = Math.max(1, Math.floor((1414 + GAP) / (CAB + H + GAP)));
  const cab = `<div style="font:15px Arial,sans-serif;color:#111;padding:4px 6px 8px"><b style="font-size:17px">${esc(p.nome)}</b>${p.turma ? ' · ' + esc(p.turma) : ''}${p.layout === 'v3' ? '' : '<div style="display:flex;gap:16px;margin-top:10px"><span style="flex:3;border-bottom:1px solid #111">Nome:</span><span style="flex:1;border-bottom:1px solid #111">Nº:</span></div>'}</div>`;
  box.innerHTML = `
    ${vs.length > 1 ? `<div class="seg" role="group" aria-label="Versão">${vs.map(x => `<button data-cv="${esc(x.key)}" aria-pressed="${x.key === cartaoVer}">${esc(x.v)}</button>`).join('')}</div>` : ''}
    <div class="sheet">${cab}${svg}</div>
    <p class="hint" style="margin-top:8px">${e.rows.length} itens · cabem <b>${porFolha}</b> ${porFolha === 1 ? 'cartão' : 'cartões'} por folha A4.${p.origem === 'site' ? ' O site já imprime este cartão junto com a prova; aqui é para repor um cartão perdido.' : ''}</p>
    <div class="grid2"><div><label for="cFolhas">Folhas A4</label><input id="cFolhas" type="number" inputmode="numeric" min="1" max="30" value="1"></div><div style="align-self:end"><button class="btn pri" id="cPdf" style="width:100%">Baixar PDF</button></div></div>
    <div class="btns"><button class="btn" id="cPng" style="flex:1">Imagem para colar na prova (PNG)</button></div>
    <details class="card tips"><summary>Ao colar no Word ou imprimir</summary><ul>
      <li>Redimensione a imagem só pelo canto, sem esticar; largura de pelo menos 12 cm.</li>
      <li>Deixe margem branca em volta dos quadrados pretos e não corte nenhum deles.</li>
      <li>Imprima em tamanho real (100%).</li>
      <li>Cada versão tem o seu QR: use o cartão da versão certa em cada prova.</li></ul></details>`;
  $$('[data-cv]').forEach(b => b.onclick = () => { cartaoVer = b.dataset.cv; renderCartao(); });
  const gera = async fn => { try { await fn(); } catch (err) { toast('Não consegui gerar o arquivo: ' + (err.message || err)); } };
  $('#cPng').onclick = () => gera(async () => {
    const sc = 2, cv = document.createElement('canvas'); cv.width = 1000 * sc; cv.height = (CAB + H) * sc;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.scale(sc, sc);
    await desenhaCartao(ctx, p, svg, 0);
    salvarArquivo(`cartao-${nomeArqProva(p)}${e.v ? '-' + e.v : ''}.png`, await new Promise(r => cv.toBlob(r, 'image/png')), 'image/png');
  });
  $('#cPdf').onclick = () => gera(async () => {
    const folhas = Math.max(1, Math.min(30, parseInt($('#cFolhas').value) || 1));
    /* A4 a 150 dpi: 1240 x 1754 px, margem lateral de 1 cm */
    const PW = 1240, PH = 1754, M = 60, sc = (PW - 2 * M) / 1000, cv = document.createElement('canvas'); cv.width = PW; cv.height = PH;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PW, PH);
    const usado = porFolha * (CAB + H) + (porFolha - 1) * GAP, y0 = Math.max(0, (PH / sc - usado) / 2);
    ctx.save(); ctx.translate(M, 0); ctx.scale(sc, sc);
    for (let i = 0; i < porFolha; i++) {
      const y = y0 + i * (CAB + H + GAP); await desenhaCartao(ctx, p, svg, y);
      if (i < porFolha - 1) { ctx.setLineDash([8, 8]); ctx.strokeStyle = '#999'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, y + CAB + H + GAP / 2); ctx.lineTo(1000, y + CAB + H + GAP / 2); ctx.stroke(); ctx.setLineDash([]); }
    }
    ctx.restore();
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .92)), jpg = new Uint8Array(await blob.arrayBuffer());
    const pdf = pdfDeJpegs(Array.from({ length: folhas }, () => ({ w: PW, h: PH, jpg })));
    salvarArquivo(`cartoes-${nomeArqProva(p)}${e.v ? '-' + e.v : ''}.pdf`, pdf, 'application/pdf');
  });
}

/* ---------- DADOS ---------- */
function renderDados() {
  const ps = provasOrdenadas();
  $('#provasLista').innerHTML = ps.length ? `<div class="plist">${ps.map(p => { const vs = versoes(p), n = db.res.filter(r => r.pid === p.pid).length; return `<div class="it"><div><b>${esc(p.nome)}</b><small>${p.origem === 'site' ? 'do site' : 'criada no app'} · ${vs.length} ${vs.length === 1 ? 'versão' : 'versões'} · ${vs[0] ? vs[0].rows.length : 0} itens · ${n} notas</small></div><button class="btn sm" data-abre="${esc(p.pid)}">Abrir</button></div>`; }).join('')}</div>` : '<p class="hint">Nenhuma prova ainda.</p>';
  $$('[data-abre]').forEach(b => b.onclick = () => { db.cur = b.dataset.abre; save(); go('corrigir'); });
  $('#ver').textContent = 'Corretor de Provas ' + VERSAO_APP + (NATIVO ? ' · app Android' : ' · web');
}
$('#impJson').onclick = () => $('#fileJson').click();
$('#fileJson').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let d; try { d = JSON.parse(await f.text()); } catch (err) { toast('Arquivo .json inválido'); return; }
  const r = importar(d); save(); render();
  toast(r, 4500);
};
/* aceita: banco/backup do site (keys) e cópia do app (provas, res) */
function importar(d) {
  let nP = 0, nV = 0, nR = 0, man = 0;
  if (d && d.keys && typeof d.keys === 'object') {
    for (const [pid, ent] of Object.entries(d.keys)) {
      if (!ent || !ent.v) continue;
      let p = db.provas[pid];
      if (!p) { p = db.provas[pid] = { pid, nome: ent.nome || 'Prova', turma: ent.turma || '', origem: 'site', layout: (['v2', 'v3'].includes(ent.layout) ? ent.layout : 'v1'), at: ent.at || agora(), vers: [] }; nP++; }
      if (!p.edNome) p.nome = ent.nome || p.nome; if (ent.turma && !p.turma) p.turma = ent.turma; p.layout = (['v2', 'v3'].includes(ent.layout) ? ent.layout : 'v1'); if (ent.at) p.at = ent.at;
      for (const [key, rows] of Object.entries(ent.v)) {
        if (!Array.isArray(rows) || !rows.length) continue;
        const i = key.lastIndexOf('.'), v = key.slice(0, i), h = key.slice(i + 1);
        const nr = rows.map(r => ({ q: r.q, lab: String(r.lab), opts: +r.opts, ans: Number.isInteger(r.ans) ? r.ans : -1, pts: +r.pts || 0, L: r.L || L.slice(0, r.opts), ...(r.qid != null ? { qid: r.qid, qo: r.qo } : {}), ...(Array.isArray(r.perm) ? { perm: r.perm } : {}), ...(Number.isInteger(r.vi) ? { vi: r.vi } : {}) }));
        const ex = p.vers.find(x => x.key === key);
        if (ex) { if (ex.ed) { man++; continue; } ex.rows = nr; }
        else { p.vers.push({ key, v, h, rows: nr, ed: false }); nV++; }
      }
      if (!db.cur) db.cur = pid;
    }
  }
  if (d && d.provas && typeof d.provas === 'object' && !Array.isArray(d.provas)) {
    for (const p of Object.values(d.provas)) { if (!p || !p.pid || !Array.isArray(p.vers)) continue; if (!db.provas[p.pid]) nP++; db.provas[p.pid] = p; }
    if (Array.isArray(d.res)) { const ids = new Set(db.res.map(r => r.id)); for (const r of d.res) if (r && r.id && !ids.has(r.id)) { db.res.push(r); nR++; } }
  }
  if (!nP && !nV && !nR && !man) return Object.keys(d || {}).length && (d.keys || d.provas) ? 'Nada novo: os gabaritos já estavam no app.' : 'Este arquivo não tem gabaritos. No site, monte e imprima a prova com o cartão de QR, depois exporte o banco.';
  return [nP && nP + (nP === 1 ? ' prova nova' : ' provas novas'), nV && nV + ' gabaritos', nR && nR + ' notas', man && man + ' gabaritos editados no app mantidos'].filter(Boolean).join(', ');
}
$('#bkExp').onclick = () => salvarArquivo('corretor-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ app: 'corretor-provas', versao: VERSAO_APP, provas: db.provas, res: db.res }), 'application/json');
$('#zerar').onclick = ev => { const b = ev.currentTarget; if (!b.dataset.c) { b.dataset.c = 1; b.textContent = 'Confirmar: apagar tudo'; setTimeout(() => { delete b.dataset.c; b.textContent = 'Apagar tudo'; }, 5000); return; } db = { provas: {}, res: [], cur: null, turma: '', vsel: 'auto' }; save(); toast('Dados apagados'); render(); };

/* ---------- arquivos: navegador ou Android ---------- */
async function salvarArquivo(nome, dados, mime) {
  const blob = dados instanceof Blob ? dados : new Blob([dados], { type: mime });
  if (NATIVO) {
    try {
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
      const w = await plugin('Filesystem').writeFile({ path: nome, data: b64, directory: 'CACHE' });
      await plugin('Share').share({ title: nome, url: w.uri, dialogTitle: 'Salvar ou enviar' });
      return;
    } catch (e) { if (String(e && e.message || e).match(/cancel/i)) return; toast('Não consegui compartilhar: ' + (e.message || e)); return; }
  }
  const file = new File([blob], nome, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: nome }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Arquivo salvo: ' + nome);
}

/* botão voltar do Android fecha câmera e janelas antes de sair */
if (NATIVO && plugin('App')) plugin('App').addListener('backButton', () => {
  if ($('#rev').open) fecharRevisao(); else if ($('#dlgNova').open) $('#dlgNova').close(); else if (stream) fecharCamera(); else if (viewAtual !== 'corrigir') go('corrigir'); else plugin('App').exitApp();
});

if ('serviceWorker' in navigator && !NATIVO && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
window.__corretor = { get db() { return db; }, save, importar, corrige, lerCanvas, paraCanvas, versoes };
go('corrigir');
