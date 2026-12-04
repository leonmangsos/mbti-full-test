(function () {
  'use strict';
  const D = window.MBTI_DATA;
  const Q = D.questions, N = Q.length;
  const KEY = 'mbti93_progress_v1';
  const SHARE_CODE = 'SZKIXAX73E';
  const IS_WECHAT = /MicroMessenger/i.test(navigator.userAgent || '');
  const NEEDS_CODE = /app-tencent\.workbuddy\.host$/i.test(location.hostname || '');
  const BASE_URL = location.origin + location.pathname +
    ((location.search || '').indexOf('sharecode=') >= 0 ? location.search : (NEEDS_CODE ? '?sharecode=' + SHARE_CODE : ''));
  const WEIGHT = [2, 1, 0, 1, 2];
  const LABELS = ['A 更符合', 'A 略符合', '说不清', 'B 略符合', 'B 更符合'];
  const ROLES = ['主导功能', '辅助功能', '第三功能', '劣势功能'];
  const DIM_ORDER = ['EI', 'SN', 'TF', 'JP'];
  const $ = function (s) { return document.querySelector(s); };
  const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  let idx = 0;
  let answers = new Array(N).fill(null);
  let toastTimer = null;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p && Array.isArray(p.answers) && p.answers.length === N) {
        answers = p.answers;
        idx = Math.min(Math.max(0, p.idx | 0), N - 1);
      }
    } catch (e) { /* 忽略损坏的本地数据 */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ answers: answers, idx: idx })); } catch (e) { }
  }
  function hasProgress() { return answers.some(function (v) { return v !== null; }); }
  function answeredCount() { return answers.filter(function (v) { return v !== null; }).length; }

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2300);
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = function (v) { return Math.max(0, Math.min(255, Math.round(v + amt))); };
    return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }
  function copy(text, okMsg) {
    const done = function () { toast(okMsg || '已复制'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); });
    } else fallback();
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动选择文字'); }
      document.body.removeChild(ta);
    }
  }

  /* ---------- 路由 ---------- */
  function go(hash) {
    const target = hash ? '#' + hash.replace(/^#/, '') : '';
    if (location.hash === target) route(); else location.hash = hash;
  }
  function show(name) {
    ['home', 'quiz', 'result', 'atlas', 'about'].forEach(function (v) {
      $('#view-' + v).classList.toggle('hidden', v !== name);
    });
    document.querySelectorAll('.nav-link').forEach(function (b) {
      b.classList.toggle('active', (name === 'atlas' && b.dataset.go === 'atlas') || (name === 'about' && b.dataset.go === 'about'));
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function route() {
    const h = location.hash.replace(/^#/, '');
    const tm = /(?:[?&])t=([A-Za-z]{4})(?:&|$)/.exec(location.search || '');
    const sharedType = tm ? tm[1] : null;
    if (!h && sharedType) { show('result'); renderResult(sharedType.toUpperCase(), 'shared'); return; }
    if (h === 'quiz') { show('quiz'); renderQuestion(); return; }
    if (h === 'atlas') { show('atlas'); renderAtlas(); return; }
    if (h === 'about') { show('about'); renderAbout(); return; }
    if (h === 'result') {
      if (answeredCount() < N) { go(''); return; }
      const r = compute(); show('result'); renderResult(r.code, 'mine', r); return;
    }
    if (h.indexOf('type=') === 0) { show('result'); renderResult(h.slice(5).toUpperCase(), 'atlas'); return; }
    if (h.indexOf('t=') === 0) { show('result'); renderResult(h.slice(2).toUpperCase(), 'shared'); return; }
    show('home'); renderHome();
  }

  /* ---------- 首页 ---------- */
  function renderHome() {
    $('#btn-resume').classList.toggle('hidden', !hasProgress());
    $('#home-foot').textContent = hasProgress()
      ? '上次进度已保存，随时可以继续。'
      : '无需注册，进度只保存在你的浏览器里。';
  }

  /* ---------- 答题 ---------- */
  function renderQuestion() {
    const q = Q[idx], dim = D.dimensions[q.d];
    $('#q-index').textContent = '第 ' + (idx + 1) + ' 题';
    $('#q-count').textContent = (idx + 1) + ' / ' + N;
    $('#q-dim').textContent = dim.name;
    $('#q-dim').style.color = dim.color;
    $('#q-dim').style.borderColor = dim.color + '55';
    $('#q-fill').style.width = ((idx + (answers[idx] !== null ? 1 : 0)) / N * 100) + '%';
    $('#q-a').innerHTML = '<span class="q-badge">A</span><span>' + esc(q.a) + '</span>';
    $('#q-b').innerHTML = '<span class="q-badge">B</span><span>' + esc(q.b) + '</span>';
    $('#q-scale').innerHTML = LABELS.map(function (l, i) {
      return '<button class="scale-btn ' + (i < 2 ? 'side-a' : i > 2 ? 'side-b' : 'mid') + (answers[idx] === i ? ' on' : '') + '" data-v="' + i + '" aria-label="' + l + '">' +
        '<span class="bubble">' + (i === 2 ? '○' : (i < 2 ? 'A' : 'B')) + '</span><span class="lbl">' + l + '</span></button>';
    }).join('');
    $('#btn-prev').disabled = idx === 0;
    $('#btn-prev').style.opacity = idx === 0 ? '.4' : '1';
    const card = $('#quiz-card'); card.classList.remove('switch'); void card.offsetWidth; card.classList.add('switch');
  }
  let choosing = false;
  function choose(v) {
    if (choosing) return;
    choosing = true;
    answers[idx] = v; save();
    $('#q-fill').style.width = ((idx + 1) / N * 100) + '%';
    document.querySelectorAll('.scale-btn').forEach(function (b) { b.classList.toggle('on', +b.dataset.v === v); });
    setTimeout(function () {
      choosing = false;
      if (location.hash !== '#quiz') return;
      if (idx < N - 1) { idx++; save(); renderQuestion(); }
      else finish();
    }, 190);
  }
  function finish() {
    save();
    go('result');
    toast('93 题已完成，正在生成你的解读');
  }

  /* ---------- 计分 ---------- */
  function compute() {
    const s = { EI: { E: 0, I: 0 }, SN: { S: 0, N: 0 }, TF: { T: 0, F: 0 }, JP: { J: 0, P: 0 } };
    answers.forEach(function (v, i) {
      if (v === null || v === 2) return;
      const q = Q[i], w = WEIGHT[v];
      s[q.d][v < 2 ? q.x : q.y] += w;
    });
    let code = '', ties = [];
    const detail = DIM_ORDER.map(function (d) {
      const o = s[d], L = D.dimensions[d].left, R = D.dimensions[d].right;
      const total = o[L] + o[R];
      let winner = o[L] >= o[R] ? L : R;
      if (o[L] === o[R]) ties.push(d);
      const lp = total ? o[L] / total * 100 : 50;
      const clarity = total ? Math.abs(o[L] - o[R]) / total : 0;
      const level = clarity >= .5 ? '非常清晰' : clarity >= .28 ? '清晰' : clarity >= .12 ? '温和' : '接近平衡';
      code += winner;
      return { d: d, winner: winner, left: L, right: R, lp: lp, rp: total ? o[R] / total * 100 : 50, leftScore: o[L], rightScore: o[R], clarity: clarity, level: level, total: total };
    });
    return { code: code, scores: s, detail: detail, ties: ties };
  }

  /* ---------- 结果 ---------- */
  function typeCardHtml(code, t) {
    return '<button class="type-card" data-type="' + code + '" style="--tc:' + t.color + '">' +
      '<div class="tc-code">' + code + '</div><div class="tc-name">' + t.name + ' · ' + t.group + '</div>' +
      '<div class="tc-tag">' + t.tag + '</div><div class="tc-brief">' + t.brief + '</div></button>';
  }
  function renderResult(code, mode, result) {
    const t = D.types[code];
    if (!t) { go('atlas'); toast('没有找到这个人格类型'); return; }
    const c = t.color;
    let html = '';
    const kicker = mode === 'mine' ? 'YOUR PERSONALITY TYPE' : mode === 'shared' ? 'SHARED PERSONALITY TYPE' : 'PERSONALITY ATLAS';
    const notice = mode === 'shared' ? '<div class="rh-badges" style="margin-top:14px"><span class="rh-badge">朋友分享的结果 · 点下方做同款测试</span></div>'
      : mode === 'atlas' ? '<div class="rh-badges" style="margin-top:14px"><span class="rh-badge">图鉴预览 · 非你的测试结果</span></div>' : '';
    html += '<div class="result-hero" style="background:linear-gradient(125deg,' + shade(c, -55) + ',' + c + ')"><div class="rh-inner">' +
      '<div class="rh-kicker">' + kicker + '</div>' +
      '<div class="rh-code">' + code + '</div>' +
      '<div><span class="rh-name">' + t.name + '</span><span class="rh-tag">' + t.tag + '</span></div>' +
      '<p class="rh-brief">' + t.brief + '</p>' +
      '<div class="rh-badges"><span class="rh-badge">' + t.group + '</span>' + code.split('').map(function (x, i) {
        const dm = D.dimensions[DIM_ORDER[i]];
        return '<span class="rh-badge">' + x + ' · ' + (x === dm.left ? dm.leftName : dm.rightName) + '</span>';
      }).join('') + '</div>' + notice + '</div></div>';

    if (mode === 'mine' && result) {
      const rows = result.detail.map(function (r) {
        const dim = D.dimensions[r.d];
        return '<div class="dim-row"><div class="dr-head"><b>' + dim.name + ' · ' + (r.winner === r.left ? dim.leftName : dim.rightName) + '</b><span>倾向' + r.level + ' · ' + Math.round(Math.max(r.lp, r.rp)) + '%</span></div>' +
          '<div class="dr-bar" style="--dc:' + dim.color + '"><i class="l" style="width:' + r.lp + '%"></i><i class="r" style="width:' + r.rp + '%"></i></div>' +
          '<div class="dr-ends"><span class="' + (r.winner === r.left ? 'on' : '') + '" style="' + (r.winner === r.left ? 'color:' + dim.color + ';font-weight:700' : '') + '">' + r.left + ' ' + r.leftScore + ' 分 · <b>' + dim.leftName + '</b></span>' +
          '<span style="' + (r.winner === r.right ? 'color:' + dim.color + ';font-weight:700' : '') + '"><b>' + dim.rightName + '</b> · ' + r.rightScore + ' 分 ' + r.right + '</span></div></div>';
      }).join('');
      html += '<div class="card"><h3>四个维度的得分</h3><p class="card-sub">每题按「明显 2 分 / 略偏 1 分 / 说不清 0 分」累计；条形长度表示两端的相对占比。</p>' +
        '<div class="dim-rows">' + rows + '</div>' +
        (result.ties.length ? '<div class="note-box" style="margin-top:22px">有 ' + result.ties.length + ' 个维度两端得分完全相同，本工具按维度首字母默认归类并标记为「接近平衡」。这类维度更值得结合真实生活体会再看一遍。</div>' : '') +
        '</div>';
    }

    html += '<div class="card"><h3>你大概是这样的人</h3><p class="lead-text">' + t.desc + '</p></div>';

    html += '<div class="card"><h3>认知功能栈</h3><p class="card-sub">在八功能模型里，每一型都由四个功能按主导到劣势的顺序构成，它比四个字母更能解释行为差异。</p>' +
      '<div class="stack">' + t.stack.map(function (f, i) {
        const fn = D.functions[f];
        return '<div class="stack-item" style="--op:' + (1 - i * .22) + '"><div class="stack-role">' + ROLES[i] + '</div>' +
          '<div class="stack-code">' + f + '</div><div class="stack-name">' + fn.name + '</div>' +
          '<div class="stack-text">' + fn.text + '</div></div>';
      }).join('') + '</div></div>';

    html += '<div class="two-col">' +
      '<div class="card"><h3>常见优势</h3><ul class="list-clean">' + t.strengths.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>' +
      '<div class="card"><h3>可能的盲点</h3><ul class="list-clean warn">' + t.blind.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>' +
      '</div>';
    html += '<div class="card"><h3>适合的职业方向</h3><p class="card-sub">方向参考而非限制，实际选择仍取决于能力、经验与机会。</p><div class="tags">' +
      t.careers.map(function (x) { return '<span class="tag">' + x + '</span>'; }).join('') + '</div></div>';
    html += '<div class="two-col">' +
      '<div class="card"><h3>关系与沟通</h3><p class="lead-text">' + t.relations + '</p></div>' +
      '<div class="card"><h3>成长建议</h3><p class="lead-text">' + t.growth + '</p></div>' +
      '</div>';

    if (mode === 'mine') {
      html += '<div class="result-actions">' +
        '<button class="btn btn-primary" id="act-share">复制我的结果链接</button>' +
        '<button class="btn btn-ghost" id="act-copy">复制文字版解读</button>' +
        '<button class="btn btn-outline" id="act-retry">重新测试</button>' +
        '<button class="btn btn-outline" id="act-qr">微信扫码分享</button></div>';
    } else if (mode === 'shared') {
      html += '<div class="result-actions"><button class="btn btn-primary" id="act-own">做同款测试</button>' +
        '<button class="btn btn-ghost" id="act-atlas2">浏览 16 型图鉴</button>' +
        '<button class="btn btn-outline" id="act-qr">微信扫码分享</button></div>';
    } else {
      html += '<div class="result-actions"><button class="btn btn-primary" id="act-own">测出我的类型</button>' +
        '<button class="btn btn-ghost" id="act-atlas2">返回 16 型图鉴</button>' +
        '<button class="btn btn-outline" id="act-qr">微信扫码分享</button></div>';
    }
    html += '<div class="share-hint">结果是自我探索的起点，不是标签或结论；人比任何模型都更复杂。</div>';
    $('#result-content').innerHTML = html;

    if (mode === 'mine') {
      $('#act-share').onclick = function () {
        copy(BASE_URL + (BASE_URL.indexOf('?') >= 0 ? '&' : '?') + 't=' + result.code, '结果链接已复制，发给朋友看看吧');
      };
      $('#act-copy').onclick = function () {
        const text = ['我的 MBTI 完整版测试结果：' + result.code + '（' + t.name + ' · ' + t.tag + '）',
          t.brief,
          '四个维度：' + result.detail.map(function (r) { return r.winner + ' ' + Math.round(Math.max(r.lp, r.rp)) + '%（' + r.level + '）'; }).join(' / '),
          '认知功能栈：' + t.stack.join(' → '),
          '优势：' + t.strengths.join('、'),
          '成长建议：' + t.growth].join('\n\n');
        copy(text, '文字版解读已复制');
      };
      $('#act-retry').onclick = function () {
        if (!window.confirm('重新开始将清空当前答案与结果，确定吗？')) return;
        answers = new Array(N).fill(null); idx = 0; save(); startQuiz();
      };
    } else {
      $('#act-own').onclick = function () { startQuiz(true); };
      $('#act-atlas2').onclick = function () { go('atlas'); };
    }
  }
  function startQuiz(keep) {
    if (!keep) { answers = new Array(N).fill(null); idx = 0; }
    else if (answeredCount() === N) { answers = new Array(N).fill(null); idx = 0; }
    save(); go('quiz');
  }

  /* ---------- 图鉴 ---------- */
  function renderAtlas() {
    $('#atlas-content').innerHTML = D.groups.map(function (g) {
      const list = Object.keys(D.types).filter(function (c) { return D.types[c].group === g; });
      return '<div class="atlas-group"><div class="group-head"><h3>' + g + '</h3><span>' + list.length + ' 型</span></div>' +
        '<div class="type-grid">' + list.map(function (c) { return typeCardHtml(c, D.types[c]); }).join('') + '</div></div>';
    }).join('');
    document.querySelectorAll('.type-card').forEach(function (b) {
      b.onclick = function () { go('type=' + b.dataset.type); };
    });
  }

  /* ---------- 关于 ---------- */
  function renderAbout() {
    $('#about-content').innerHTML =
      '<div class="about-dims">' + DIM_ORDER.map(function (d) {
        const o = D.dimensions[d];
        return '<div class="about-dim"><div class="ad-title"><span class="ad-letter" style="background:' + o.color + '">' + o.left + '</span>' +
          '<span style="color:var(--ink3)">/</span><span class="ad-letter" style="background:' + shade(o.color, 55) + '">' + o.right + '</span>' +
          '<span>' + o.name + '</span></div><p class="ad-intro">' + o.intro + '</p><div class="ad-ends">' +
          '<div><b>' + o.leftName + '</b>：' + o.leftDesc + '</div><div><b>' + o.rightName + '</b>：' + o.rightDesc + '</div></div></div>';
      }).join('') + '</div>' +
      '<div class="card"><h3>怎么计分</h3><p class="card-sub">' + N + ' 题按四个维度分组，题序经过固定打乱，哪句话作为 A 或 B 也已随机化。</p>' +
      '<div class="steps"><div class="step"><b>A / B 是什么意思</b><p>每题左右并排两句相反的描述：左边标为 A、右边标为 B，只是句子编号。选 A 表示左边那句更符合你，选 B 表示右边那句更符合你，与对错、好坏无关；下方五个选项同样从左到右连续过渡，越靠左越偏 A、越靠右越偏 B。</p></div>' +
      '<div class="step"><b>五级迫选</b><p>五个选项从左到右为「A 更符合、A 略符合、说不清、B 略符合、B 更符合」；「更符合」记 2 分，「略符合」记 1 分，「说不清」不计分，分数归给该句所属的一端。</p></div>' +
      '<div class="step"><b>维度归类</b><p>四个维度分别累计两端得分，取较高的一端组成类型代码；两端的差距同时决定倾向清晰度。</p></div>' +
      '<div class="step"><b>深度解读</b><p>依据类型输出认知功能栈、优势与盲点、职业方向、关系与成长建议，并生成可分享的结果链接。</p></div></div></div>' +
      '<div class="card"><h3>使用说明与边界</h3><div class="disclaimer">' +
      '本测试为基于 MBTI（Myers-Briggs Type Indicator）理论模型的自编自测工具，题目与解读均为原创，非官方授权量表，也不等同于心理咨询中的标准化人格测量。<br>' +
      '人格倾向是连续的，分类只是便于沟通的简化；同一个人不同时期、不同情境下的作答也可能不同。结果不构成心理诊断、临床评估、招聘筛选或教育分流的依据。<br>' +
      '作答进度与答案仅保存在当前浏览器的本地存储中，不会上传到服务器；清除浏览器数据会一并删除。分享链接只包含四个字母的类型代码，不含任何答题记录。' +
      '</div></div>';
  }

  /* ---------- 微信分享 ---------- */
  function openQr() { $('#qr-modal').classList.remove('hidden'); }
  function closeQr() { $('#qr-modal').classList.add('hidden'); }
  if (IS_WECHAT) $('#wx-tip').classList.remove('hidden');

  /* ---------- 事件 ---------- */
  document.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { go(b.dataset.go === 'home' ? '' : b.dataset.go); }; });
  document.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = closeQr; });
  $('#nav-share').onclick = openQr;
  $('#btn-qr').onclick = openQr;
  $('#qr-copy').onclick = function () { copy(BASE_URL, '测试链接已复制，发给朋友即可打开'); };
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#act-qr')) openQr(); });
  $('#btn-start').onclick = function () {
    if (hasProgress() && !window.confirm('已有未完成或已完成的测试进度，开始新测试会清空它。确定重新开始吗？')) return;
    startQuiz();
  };
  $('#btn-resume').onclick = function () {
    if (answeredCount() === N) { go('result'); }
    else { idx = answers.findIndex(function (v) { return v === null; }); if (idx < 0) idx = N - 1; save(); go('quiz'); }
  };
  $('#btn-prev').onclick = function () { if (idx > 0) { idx--; save(); renderQuestion(); } };
  $('#btn-quit').onclick = function () { save(); go(''); toast('进度已保存'); };
  $('#q-scale').onclick = function (e) {
    const b = e.target.closest('.scale-btn'); if (b) choose(+b.dataset.v);
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeQr(); return; }
    if (location.hash !== '#quiz' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^[1-5]$/.test(e.key)) { e.preventDefault(); choose(+e.key - 1); }
    else if (e.key === 'ArrowLeft' && idx > 0) { e.preventDefault(); idx--; save(); renderQuestion(); }
    else if (e.key === 'ArrowRight' && answers[idx] !== null && idx < N - 1) { e.preventDefault(); idx++; save(); renderQuestion(); }
  });
  window.addEventListener('hashchange', route);
  load(); route();
})();
