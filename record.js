/*
 * 音色录制页：单选语种 → 枚举全部可上屏符号 → 逐条录音 / 播放 / 删除 → 批量导出导入
 */
(function () {
  'use strict';

  var DATA = window.BRAILLE_DATA;
  var Store = window.BrailleVoiceStore;
  var PREFERRED_KEY = 'braille-preferred';
  var MAX_MS = 6000;   // 单条最长录制时长
  var STEP = 120;      // 每组首屏渲染条数

  var el = {};
  var current = null;        // 当前语种的条目结构
  var textCells = {};        // 明文 → 盲符格串
  var recorded = {};         // 明文 → { dur, at }
  var filter = { q: '', group: 'all' };
  var limits = {};           // 分组 → 已展开条数
  var rows = {};             // 明文 → 行元素
  var groupCountEls = {};
  var rec = { recorder: null, stream: null, text: '', row: null, lang: '', cells: '', startedAt: 0, timer: 0, chunks: [] };
  var audio = null;
  var audioUrl = '';

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function display(text) { return text === ' ' ? '空格' : text; }
  function status(msg) { if (el.recordStatus) el.recordStatus.textContent = msg || ''; }

  /* ---------------- 语种与数据 ---------------- */
  function buildLangSelect() {
    el.langSelect.innerHTML = '';
    DATA.order.forEach(function (code) {
      var profile = DATA.profiles[code];
      if (!profile || profile.unsupported) return;
      var opt = document.createElement('option');
      opt.value = code;
      opt.textContent = profile.name + '（' + code + '）';
      el.langSelect.appendChild(opt);
    });
  }

  function defaultLang() {
    var saved = '';
    try { saved = localStorage.getItem(PREFERRED_KEY) || ''; } catch (e) {}
    if (saved && DATA.profiles[saved] && !DATA.profiles[saved].unsupported) return saved;
    if (DATA.profiles.zh && !DATA.profiles.zh.unsupported) return 'zh';
    return el.langSelect.options.length ? el.langSelect.options[0].value : 'en';
  }

  function loadLanguage(code) {
    stopRecording();
    stopAudio();
    current = window.BrailleRecordEntries.build(code);
    textCells = {};
    current.groups.forEach(function (group) {
      group.items.forEach(function (item) { textCells[item.text] = item.cells; });
    });
    filter.group = 'all';
    filter.q = el.searchInput.value.trim();
    limits = {};
    rows = {};
    groupCountEls = {};
    el.langSelect.value = code;
    loadRecorded().then(renderAll);
  }

  function loadRecorded() {
    recorded = {};
    return Store.listLang(current.code).then(function (list) {
      list.forEach(function (item) {
        recorded[item.text] = { dur: item.dur || 0, at: item.at || 0 };
      });
    });
  }

  /* ---------------- 渲染 ---------------- */
  function renderAll() {
    renderFilters();
    renderList();
    updateStats();
  }

  function matches(item) {
    if (!filter.q) return true;
    var q = filter.q.toLowerCase();
    return item.text.toLowerCase().indexOf(q) >= 0 || (item.cells || '').indexOf(filter.q) >= 0;
  }

  function renderFilters() {
    el.groupFilter.innerHTML = '';
    var chips = [{ key: 'all', title: '全部', count: current.total }];
    current.groups.forEach(function (group) {
      chips.push({ key: group.key, title: group.title, count: group.items.length });
    });
    chips.forEach(function (chip) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-chip' + (filter.group === chip.key ? ' is-on' : '');
      btn.textContent = chip.title + ' ' + chip.count;
      btn.addEventListener('click', function () {
        if (rec.recorder) { status('请先停止当前录音再切换分组'); return; }
        filter.group = chip.key;
        limits = {};
        renderFilters();
        renderList();
      });
      el.groupFilter.appendChild(btn);
    });
  }

  function groupCountText(group) {
    var done = 0;
    group.items.forEach(function (item) { if (recorded[item.text]) done++; });
    var hits = filter.q ? group.items.filter(matches).length : group.items.length;
    return '已录 ' + done + ' / ' + group.items.length +
      (hits !== group.items.length ? ' · 命中 ' + hits : '');
  }

  function renderList() {
    if (rec.recorder) return;
    el.recordList.innerHTML = '';
    rows = {};
    groupCountEls = {};
    el.listSummary.textContent = '';

    if (!current) return;
    if (!current.total) {
      el.recordList.innerHTML = '<p class="empty">该语种暂无可录制的盲文符号</p>';
      return;
    }

    var shown = 0;
    current.groups.forEach(function (group) {
      if (filter.group !== 'all' && filter.group !== group.key) return;
      var items = group.items.filter(matches);
      if (!items.length) return;
      var limit = limits[group.key] || STEP;
      var slice = items.slice(0, limit);
      shown += slice.length;

      var section = document.createElement('div');
      section.className = 'record-group';

      var head = document.createElement('div');
      head.className = 'group-head';
      var title = document.createElement('span');
      title.textContent = group.title;
      var count = document.createElement('span');
      count.className = 'group-count';
      count.textContent = groupCountText(group);
      groupCountEls[group.key] = count;
      head.appendChild(title);
      head.appendChild(count);
      section.appendChild(head);

      slice.forEach(function (item) { section.appendChild(buildRow(item)); });

      if (items.length > slice.length) {
        var more = document.createElement('button');
        more.type = 'button';
        more.className = 'more-btn';
        more.textContent = '显示更多（剩余 ' + (items.length - slice.length) + ' 条）';
        more.addEventListener('click', function () {
          limits[group.key] = slice.length + STEP;
          renderList();
        });
        section.appendChild(more);
      }
      el.recordList.appendChild(section);
    });

    if (!shown) {
      el.recordList.innerHTML = '<p class="empty">没有匹配的条目</p>';
    }
    el.listSummary.textContent = '显示 ' + shown + ' 条 / 共 ' + current.total + ' 条';
  }

  function buildRow(item) {
    var row = document.createElement('div');
    row.className = 'record-row';
    row.dataset.text = item.text;

    var text = document.createElement('span');
    text.className = 'row-text';
    text.textContent = display(item.text);
    text.title = item.text;

    var cells = document.createElement('span');
    cells.className = 'row-cells';
    cells.textContent = item.cells || '';

    var stateEl = document.createElement('span');
    stateEl.className = 'row-state';

    var actions = document.createElement('span');
    actions.className = 'row-actions';

    var recBtn = document.createElement('button');
    recBtn.type = 'button';
    recBtn.className = 'row-btn is-rec';
    recBtn.textContent = '录音';
    recBtn.addEventListener('click', function () {
      if (rec.recorder && rec.text === item.text) stopRecording();
      else if (rec.recorder) status('请先停止当前录音');
      else startRecording(item.text, row);
    });

    var playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'row-btn is-play';
    playBtn.textContent = '播放';
    playBtn.addEventListener('click', function () { play(item.text); });

    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'row-btn is-del';
    delBtn.textContent = '删除';
    delBtn.addEventListener('click', function () { removeClip(item.text, row); });

    actions.appendChild(recBtn);
    actions.appendChild(playBtn);
    actions.appendChild(delBtn);
    row.appendChild(text);
    row.appendChild(cells);
    row.appendChild(stateEl);
    row.appendChild(actions);

    rows[item.text] = row;
    updateRowState(row, item.text);
    return row;
  }

  function updateRowState(row, text) {
    if (!row) return;
    var info = recorded[text];
    row.classList.toggle('is-done', !!info);
    var stateEl = row.querySelector('.row-state');
    if (stateEl) stateEl.textContent = info ? '已录 ' + (info.dur ? info.dur.toFixed(1) + 's' : '') : '未录';
    var playBtn = row.querySelector('.is-play');
    var delBtn = row.querySelector('.is-del');
    if (playBtn) playBtn.disabled = !info;
    if (delBtn) delBtn.disabled = !info;
  }

  function refreshGroupCounts() {
    current.groups.forEach(function (group) {
      var node = groupCountEls[group.key];
      if (node) node.textContent = groupCountText(group);
    });
  }

  function updateStats() {
    if (!current) return;
    var done = 0;
    Object.keys(textCells).forEach(function (text) { if (recorded[text]) done++; });
    el.langStat.textContent = '已录 ' + done + ' / 共 ' + current.total + ' 条';
    Store.summary().then(function (summary) {
      el.globalStat.textContent = summary.total + ' 条 · ' +
        Object.keys(summary.byLang).length + ' 个语种';
    });
  }

  /* ---------------- 录音 ---------------- */
  function supportedMime() {
    if (!window.MediaRecorder) return '';
    var candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (var i = 0; i < candidates.length; i++) {
      if (window.MediaRecorder.isTypeSupported(candidates[i])) return candidates[i];
    }
    return '';
  }

  function ensureStream() {
    if (rec.stream && rec.stream.active) return Promise.resolve(rec.stream);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error('当前浏览器不支持录音'));
    }
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      rec.stream = stream;
      el.micState.textContent = '麦克风：已就绪';
      return stream;
    });
  }

  function tick() {
    if (!rec.recorder) return;
    var elapsed = Date.now() - rec.startedAt;
    var btn = rec.row ? rec.row.querySelector('.is-rec') : null;
    if (btn) btn.textContent = '停止 ' + (elapsed / 1000).toFixed(1) + 's';
    if (elapsed >= MAX_MS) stopRecording();
  }

  function startRecording(text, row) {
    if (rec.recorder) return;
    status('正在请求麦克风权限…');
    ensureStream().then(function (stream) {
      var mime = supportedMime();
      var recorder;
      try {
        recorder = mime ? new window.MediaRecorder(stream, { mimeType: mime }) : new window.MediaRecorder(stream);
      } catch (e) {
        recorder = new window.MediaRecorder(stream);
      }
      stopAudio();
      rec.chunks = [];
      rec.recorder = recorder;
      rec.text = text;
      rec.row = row;
      rec.lang = current.code;
      rec.cells = textCells[text] || '';
      rec.startedAt = Date.now();
      recorder.ondataavailable = function (e) {
        if (e.data && e.data.size) rec.chunks.push(e.data);
      };
      recorder.onstop = finishRecording;
      recorder.start();
      row.classList.add('is-recording');
      el.micState.textContent = '麦克风：录音中';
      status('正在录制「' + display(text) + '」，再点一次「停止」保存');
      tick();
      rec.timer = window.setInterval(tick, 200);
    }).catch(function (err) {
      status('无法录音：' + (err && err.message ? err.message : '未知原因') + '（请允许麦克风权限）');
    });
  }

  function stopRecording() {
    if (rec.recorder && rec.recorder.state !== 'inactive') {
      try { rec.recorder.stop(); } catch (e) {}
    }
  }

  function finishRecording() {
    var row = rec.row;
    var text = rec.text;
    var lang = rec.lang || (current && current.code);
    var cells = rec.cells;
    var mime = (rec.recorder && rec.recorder.mimeType) || supportedMime() || 'audio/webm';
    var elapsed = Math.max(0, Date.now() - rec.startedAt);
    var chunks = rec.chunks;

    window.clearInterval(rec.timer);
    rec.recorder = null;
    rec.text = '';
    rec.row = null;
    rec.lang = '';
    rec.cells = '';
    rec.timer = 0;
    rec.chunks = [];
    el.micState.textContent = '麦克风：已就绪';

    if (row) {
      row.classList.remove('is-recording');
      var btn = row.querySelector('.is-rec');
      if (btn) btn.textContent = '录音';
    }
    if (!chunks.length || elapsed < 250) {
      status('录音过短，未保存');
      return;
    }

    var blob = new Blob(chunks, { type: mime });
    Store.put({
      lang: lang,
      text: text,
      cells: cells,
      mime: mime,
      dur: elapsed / 1000,
      blob: blob
    }).then(function () {
      // 录制期间若切换了语种，只保存不刷新当前列表
      if (!current || current.code !== lang) {
        status('已保存「' + display(text) + '」' + (elapsed / 1000).toFixed(1) + ' 秒');
        return;
      }
      recorded[text] = { dur: elapsed / 1000, at: Date.now() };
      updateRowState(rows[text] || row, text);
      refreshGroupCounts();
      updateStats();
      status('已保存「' + display(text) + '」' + (elapsed / 1000).toFixed(1) + ' 秒');
    }, function () {
      status('保存失败：本地存储不可用');
    });
  }

  /* ---------------- 试听与删除 ---------------- */
  function stopAudio() {
    if (audio) {
      try { audio.pause(); } catch (e) {}
      audio = null;
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      audioUrl = '';
    }
  }

  function play(text) {
    Store.get(current.code, text).then(function (record) {
      if (!record || !record.blob) { status('该条目还没有录音'); return; }
      stopAudio();
      audioUrl = URL.createObjectURL(record.blob);
      audio = new Audio(audioUrl);
      audio.onended = stopAudio;
      audio.onerror = function () { status('播放失败'); stopAudio(); };
      var playing = audio.play();
      if (playing && playing.catch) {
        playing.catch(function () { status('播放失败'); stopAudio(); });
      }
      status('试听「' + display(text) + '」');
    });
  }

  function removeClip(text, row) {
    Store['delete'](current.code, text).then(function () {
      delete recorded[text];
      updateRowState(row, text);
      refreshGroupCounts();
      updateStats();
      status('已删除「' + display(text) + '」的录音');
    }, function () {
      status('删除失败：本地存储不可用');
    });
  }

  /* ---------------- 导入导出 ---------------- */
  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' +
      pad2(d.getHours()) + pad2(d.getMinutes());
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  function exportZip(langs, name) {
    status('正在打包…');
    Store.exportZip(langs).then(function (result) {
      if (!result.count) {
        status('没有可导出的录音');
        return;
      }
      download(result.blob, name + '-' + stamp() + '.zip');
      status('已导出 ' + result.count + ' 条录音');
    }).catch(function (err) {
      status('导出失败：' + (err && err.message ? err.message : '未知原因'));
    });
  }

  function importFile(file) {
    status('正在导入 ' + file.name + '…');
    Store.importZip(file).then(function (result) {
      status('导入完成：写入 ' + result.added + ' 条' +
        (result.missing ? '，缺失音频 ' + result.missing + ' 条' : '') + '（同键录音已覆盖）');
      return loadRecorded().then(renderAll);
    }).catch(function (err) {
      status('导入失败：' + (err && err.message ? err.message : '文件无法识别'));
    });
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    el.langSelect = $('langSelect');
    el.micState = $('micState');
    el.langStat = $('langStat');
    el.globalStat = $('globalStat');
    el.searchInput = $('searchInput');
    el.groupFilter = $('groupFilter');
    el.recordStatus = $('recordStatus');
    el.recordList = $('recordList');
    el.listSummary = $('listSummary');
    el.fileInput = $('fileInput');

    window.BrailleTheme.bind($('themeSwitch'));

    buildLangSelect();
    el.langSelect.value = defaultLang();
    el.langSelect.addEventListener('change', function () { loadLanguage(el.langSelect.value); });

    el.searchInput.addEventListener('input', function () {
      if (rec.recorder) { status('录音中，停止后才能筛选'); return; }
      filter.q = el.searchInput.value.trim();
      limits = {};
      renderList();
    });

    $('btnExportLang').addEventListener('click', function () {
      exportZip([current.code], 'braille-voices-' + current.code);
    });
    $('btnExportAll').addEventListener('click', function () {
      exportZip(null, 'braille-voices-all');
    });
    $('btnImport').addEventListener('click', function () { el.fileInput.click(); });
    el.fileInput.addEventListener('change', function () {
      var file = el.fileInput.files && el.fileInput.files[0];
      el.fileInput.value = '';
      if (file) importFile(file);
    });

    window.addEventListener('beforeunload', function () {
      stopRecording();
      if (rec.stream) {
        rec.stream.getTracks().forEach(function (track) { track.stop(); });
      }
    });

    loadLanguage(el.langSelect.value);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
