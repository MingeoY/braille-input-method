/*
 * 界面层：只负责把 Pointer 操作转成「盲符 / 命令」，并渲染引擎投影。
 * 手机与桌面共用同一套渲染；仅通过 CSS 断点改变布局密度。
 */
(function () {
  'use strict';

  var DATA = window.BRAILLE_DATA;
  var engine = new window.BrailleEngine();
  // 方向顺序：中央-左-上-右-下（模式键四向语种按此顺序分配）
  var DIRS = ['left', 'up', 'right', 'down'];
  var ARROWS = { left: '←', up: '↑', right: '→', down: '↓' };
  var VOICE_LANGS = {
    zh: 'zh-CN', yue: 'zh-HK', ja: 'ja-JP', en: 'en-US',
    es: 'es-ES', fr: 'fr-FR', ru: 'ru-RU',
    el: 'el-GR', no: 'nb-NO', tl: 'fil-PH'
  };

  // 基线 5×3：第二行是模式/4/7/6/回车，第三行是 5/0/空方/8/9
  var KEY_LAYOUT = [
    { id: 'key1', label: '1号键', cells: { tap: '⠁', left: '⠅', up: '⠥', right: '⠡', down: '⠂' } },
    { id: 'key2', label: '2号键', cells: { tap: '⠃', left: '⠇', up: '⠧', right: '⠣', down: '⠆' } },
    { id: 'key3', label: '3号键', cells: { tap: '⠉', left: '⠍', up: '⠭', right: '⠩', down: '⠒' } },
    { id: 'key_add2', label: '附加2键', cells: { tap: '⠘', left: '⠜', up: '⠼', right: '⠸', down: '⠰' } },
    { id: 'key_add1', label: '附加1键', cells: { tap: '⠈', left: '⠌', up: '⠬', right: '⠨', down: '⠐' } },
    { id: 'key_mode', type: 'mode', label: '模式键' },
    { id: 'key4', label: '4号键', cells: { tap: '⠙', left: '⠝', up: '⠽', right: '⠹', down: '⠲' } },
    { id: 'key7', label: '7号键', cells: { tap: '⠛', left: '⠟', up: '⠿', right: '⠻', down: '⠶' } },
    { id: 'key6', label: '6号键', cells: { tap: '⠋', left: '⠏', up: '⠯', right: '⠫', down: '⠖' } },
    { id: 'key_enter', type: 'enter', label: '回车键' },
    { id: 'key5', label: '5号键', cells: { tap: '⠑', left: '⠕', up: '⠵', right: '⠱', down: '⠢' } },
    { id: 'key0', label: '0号键', cells: { tap: '⠚', left: '⠞', up: '⠾', right: '⠺', down: '⠴' } },
    { id: 'key_space', label: '空方键', cells: { tap: '⠀', left: '⠄', up: '⠤', right: '⠠', down: '⠀' } },
    { id: 'key8', label: '8号键', cells: { tap: '⠓', left: '⠗', up: '⠷', right: '⠳', down: '⠦' } },
    { id: 'key9', label: '9号键', cells: { tap: '⠊', left: '⠎', up: '⠮', right: '⠪', down: '⠔' } }
  ];

  var REGIONS = window.BRAILLE_REGIONS || [];
  var el = {};
  var displayMode = 'plaintext';
  var preferred = engine.enabled[0];
  var regionValue = 'custom';
  var speechEnabled = false;
  var showDiagram = true;
  var notice = '';
  var keyNodes = [];
  var modeNode = null;
  var drag = null;

  // 优先语种持久化：音色录制页默认语种与本页保持一致
  var PREFERRED_KEY = 'braille-preferred';

  // 主题：light / dark / system（跟随系统）
  var THEME_KEY = 'braille-theme';
  var theme = 'system';

  function applyTheme() {
    var root = document.documentElement;
    if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
    else root.removeAttribute('data-theme');
    if (!el.themeSwitch) return;
    Array.prototype.forEach.call(el.themeSwitch.querySelectorAll('.theme-btn'), function (btn) {
      var on = btn.dataset.theme === theme;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function setTheme(next) {
    theme = next;
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    applyTheme();
  }

  // 音色来源偏好：local 优先播放本地录制 / system 只用系统语音 / builtin 由管理员后续维护
  var VOICE_SOURCE_KEY = 'braille-voice-source';
  var voiceSource = 'local';
  var currentAudio = null;
  var currentAudioUrl = '';
  var speechSeq = 0;
  var localStats = { total: 0, byLang: {} };

  // 语音：getVoices() 异步加载，缓存并保留 utterance 引用防止 GC 中断朗读
  var availableVoices = [];
  var liveUtterances = [];
  var voiceSignature = '';
  var voiceWarned = {}; // 已提示过「缺少对应语种语音」的语种
  var lastSpeech = null; // 最近一次朗读：原文、代表汉字/读音词、所用音色
  var DISABLED_VOICES_KEY = 'braille-disabled-voices';
  var disabledVoices = {}; // voiceKey -> true，用户手动停用的音色

  function voiceKey(voice) {
    return (voice.name || '') + '|' + (voice.lang || '');
  }

  function isVoiceDisabled(voice) {
    return !!disabledVoices[voiceKey(voice)];
  }

  function enabledVoices() {
    return availableVoices.filter(function (v) { return !isVoiceDisabled(v); });
  }

  function saveDisabledVoices() {
    try {
      localStorage.setItem(DISABLED_VOICES_KEY, JSON.stringify(Object.keys(disabledVoices)));
    } catch (e) {}
  }

  function loadDisabledVoices() {
    try {
      var list = JSON.parse(localStorage.getItem(DISABLED_VOICES_KEY) || '[]');
      if (Object.prototype.toString.call(list) === '[object Array]') {
        list.forEach(function (key) { disabledVoices[key] = true; });
      }
    } catch (e) {}
  }

  function toggleVoice(voice) {
    var key = voiceKey(voice);
    if (disabledVoices[key]) delete disabledVoices[key];
    else disabledVoices[key] = true;
    saveDisabledVoices();
    voiceSignature = '';
    render();
  }

  function loadVoices() {
    if (!window.speechSynthesis) return;
    availableVoices = window.speechSynthesis.getVoices() || [];
    if (typeof renderVoices === 'function') renderVoices();
    if (el.status) render();
  }
  if (window.speechSynthesis) {
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
  }

  /* ---------------- 音色来源：本地录制 / 内置 / 系统 ---------------- */
  function localCount(code) {
    return (localStats.byLang && localStats.byLang[code]) || 0;
  }

  function setVoiceSource(source) {
    voiceSource = source;
    try { localStorage.setItem(VOICE_SOURCE_KEY, source); } catch (e) {}
    lastSpeech = null;
    render();
  }

  function stopAudio() {
    if (currentAudio) {
      try { currentAudio.pause(); } catch (e) {}
      currentAudio = null;
    }
    if (currentAudioUrl) {
      URL.revokeObjectURL(currentAudioUrl);
      currentAudioUrl = '';
    }
  }

  function refreshLocalStats() {
    if (!window.BrailleVoiceStore) return;
    window.BrailleVoiceStore.summary().then(function (stats) {
      localStats = stats || { total: 0, byLang: {} };
      if (el.status) render();
    }, function () {});
  }

  // 系统语音合成是否可用
  function systemTtsSupported() {
    return !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
  }

  // 是否有本地录音可播放（无系统语音合成时也能朗读）
  function hasLocalRecordings() {
    return !!(window.BrailleVoiceStore && window.BrailleVoiceStore.getForLangs) &&
      (localStats.total || 0) > 0;
  }

  // 任一路径可用即允许开启朗读
  function speechCapable() {
    return systemTtsSupported() || hasLocalRecordings();
  }

  // 本地优先：候选语种顺序查找录音，命中即播放；未命中由调用方回退系统语音
  function playLocalClip(text, langs, seq) {
    if (!window.BrailleVoiceStore || !window.BrailleVoiceStore.getForLangs) {
      return Promise.resolve(false);
    }
    var order = langs.slice();
    var pi = order.indexOf(preferred);
    if (pi > 0) {
      order.splice(pi, 1);
      order.unshift(preferred);
    }
    return window.BrailleVoiceStore.getForLangs(order, text).then(function (hit) {
      if (!hit || seq !== speechSeq) return false;
      stopAudio();
      try { window.speechSynthesis.cancel(); } catch (e) {}
      var url = URL.createObjectURL(hit.blob);
      var audio = new Audio(url);
      currentAudio = audio;
      currentAudioUrl = url;
      audio.onended = audio.onerror = function () {
        if (currentAudio === audio) stopAudio();
      };
      var started = audio.play();
      if (started && started.catch) {
        started.catch(function () {
          if (currentAudio === audio) stopAudio();
        });
      }
      lastSpeech = {
        raw: text,
        spoken: text,
        voiceName: '本地录音',
        voiceLang: hit.lang,
        matched: true
      };
      render();
      return true;
    }, function () {
      return false;
    });
  }

  function speakCandidate(text, langs) {
    if (!speechEnabled || !text || text === ' ' || !langs || !langs.length) return;
    var seq = ++speechSeq;
    // 只选了系统语音但浏览器不支持语音合成时，改用本地录音
    if (voiceSource !== 'local' && systemTtsSupported()) {
      doSpeak(text, langs, 0);
      return;
    }
    playLocalClip(text, langs, seq).then(function (played) {
      if (played || seq !== speechSeq) return;
      if (!speechEnabled) return;
      stopAudio();
      if (!systemTtsSupported()) {
        lastSpeech = null;
        notice = '该候选暂无本地录音，且系统语音合成不可用';
        render();
        return;
      }
      doSpeak(text, langs, 0);
    });
  }

  function $(id) { return document.getElementById(id); }

  function visualMarkup(label) {
    return '<span class="key-visual">' +
      '<span class="dir dir-up"></span>' +
      '<span class="dir dir-left"></span>' +
      '<span class="key-main"></span>' +
      '<span class="dir dir-right"></span>' +
      '<span class="dir dir-down"></span>' +
      '</span>' +
      '<span class="key-label">' + (label || '') + '</span>';
  }

  /* ---------------- 地区偏好 ---------------- */
  function resolveRegionCodes(preset) {
    var result = [];
    preset.langs.forEach(function (code) {
      var p = DATA.profiles[code];
      if (!p || p.unsupported) return;
      if (result.indexOf(code) < 0) result.push(code);
    });
    return result.slice(0, 5);
  }

  function buildRegionOptions() {
    if (!el.regionSelect) return;
    el.regionSelect.innerHTML = '';
    function addOption(value, text) {
      var opt = document.createElement('option');
      opt.value = value;
      opt.textContent = text;
      el.regionSelect.appendChild(opt);
    }
    addOption('custom', '自定义');
    REGIONS.forEach(function (preset, index) {
      addOption('region:' + index, preset.name);
    });
    syncRegionSelect();
  }

  function syncRegionSelect() {
    if (el.regionSelect && el.regionSelect.value !== regionValue) {
      el.regionSelect.value = regionValue;
    }
  }

  function applyRegionValue(value) {
    regionValue = value;
    if (value.indexOf('region:') === 0) {
      var preset = REGIONS[parseInt(value.slice(7), 10)];
      if (!preset) return;
      var codes = resolveRegionCodes(preset);
      if (!codes.length) {
        regionValue = 'custom';
        notice = '该地区暂无已支持语种';
        syncRegionSelect();
        render();
        return;
      }
      engine.setEnabled(codes);
      var pref = preset.preferred;
      if (codes.indexOf(pref) < 0) pref = codes[0];
      setPreferred(pref);
    }
    syncRegionSelect();
    render();
  }

  /* ---------------- 语种 ---------------- */
  function buildLanguageChips() {
    el.langs.innerHTML = '';
    DATA.order.forEach(function (code) {
      var p = DATA.profiles[code];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (p.unsupported ? ' is-unsupported' : '');
      btn.dataset.code = code;
      btn.innerHTML = '<span class="chip-name">' + p.name + '</span>' +
        '<span class="chip-code">' + code + '</span>';
      btn.title = p.note;
      if (p.unsupported) {
        btn.setAttribute('aria-disabled', 'true');
        btn.addEventListener('click', function () {
          notice = p.note || '暂未支持该文字';
          render();
          btn.classList.add('shake');
          setTimeout(function () { btn.classList.remove('shake'); }, 260);
        });
      } else {
        btn.addEventListener('click', function () {
          var removing = engine.enabled.indexOf(code) >= 0;
          if (!engine.toggleLanguage(code)) {
            notice = removing ? '至少保留 1 个启用语种' : '最多启用 5 个语种，请先取消一个已启用语种';
            render();
            btn.classList.add('shake');
            setTimeout(function () { btn.classList.remove('shake'); }, 260);
            return;
          }
          if (engine.enabled.indexOf(preferred) < 0) setPreferred(engine.enabled[0]);
          regionValue = 'custom';
          syncRegionSelect();
          render();
        });
      }
      el.langs.appendChild(btn);
    });
  }

  function syncLanguageChips() {
    Array.prototype.forEach.call(el.langs.children, function (btn) {
      var code = btn.dataset.code;
      var on = engine.enabled.indexOf(code) >= 0;
      btn.classList.toggle('is-on', on);
      btn.classList.toggle('is-preferred', on && code === preferred);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function modeTargets() {
    var others = engine.enabled.filter(function (code) { return code !== preferred; });
    var targets = {};
    DIRS.forEach(function (dir, index) {
      if (others[index]) targets[dir] = others[index];
    });
    return targets;
  }

  function setPreferred(code) {
    preferred = code;
    engine.setPreferred(code);
    try { localStorage.setItem(PREFERRED_KEY, code); } catch (e) {}
  }

  /* ---------------- 手势与键盘 ---------------- */
  function bindGesture(node, callback, clickTap) {
    var swiped = false;
    node.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      swiped = false;
      drag = { node: node, x: e.clientX, y: e.clientY, dir: null };
      node.setPointerCapture(e.pointerId);
      node.classList.add('is-pressed');
      e.preventDefault();
    });

    node.addEventListener('pointermove', function (e) {
      if (!drag || drag.node !== node) return;
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      var dir = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 14) {
        dir = Math.abs(dx) > Math.abs(dy)
          ? (dx > 0 ? 'right' : 'left')
          : (dy > 0 ? 'down' : 'up');
      }
      if (dir !== drag.dir) {
        drag.dir = dir;
        node.className = node.className.replace(/\s*is-dir-\w+/g, '');
        if (dir) node.classList.add('is-dir-' + dir);
      }
      e.preventDefault();
    });

    function finish(e) {
      if (!drag || drag.node !== node) return;
      var dir = drag.dir || 'tap';
      node.classList.remove('is-pressed');
      node.className = node.className.replace(/\s*is-dir-\w+/g, '');
      drag = null;
      if (!clickTap || dir !== 'tap') {
        if (clickTap) swiped = true;
        callback(dir);
      }
      if (e && e.pointerId !== undefined && node.hasPointerCapture(e.pointerId)) {
        node.releasePointerCapture(e.pointerId);
      }
    }

    node.addEventListener('pointerup', finish);
    node.addEventListener('pointercancel', function () {
      if (!drag || drag.node !== node) return;
      node.classList.remove('is-pressed');
      node.className = node.className.replace(/\s*is-dir-\w+/g, '');
      drag = null;
    });
    if (clickTap) {
      node.addEventListener('click', function () {
        if (swiped) { swiped = false; return; }
        callback('tap');
      });
    }
  }

  function buildKeyboard() {
    el.keyboard.innerHTML = '';
    keyNodes = [];
    KEY_LAYOUT.forEach(function (key) {
      var node = document.createElement('button');
      node.type = 'button';
      node.className = 'key';
      node.dataset.id = key.id;

      if (key.type === 'mode') {
        node.classList.add('key-mode');
        node.innerHTML = visualMarkup('');
        modeNode = node;
        bindGesture(node, function (dir) {
          if (dir === 'tap') {
            displayMode = displayMode === 'plaintext' ? 'braille' : 'plaintext';
            notice = displayMode === 'plaintext' ? '已切换为明文键面' : '已切换为盲文键面';
          } else {
            var code = modeTargets()[dir];
            if (code) {
              setPreferred(code);
              regionValue = 'custom';
              syncRegionSelect();
            }
          }
          render();
        }, true);
      } else if (key.type === 'enter') {
        node.classList.add('key-enter');
        node.innerHTML = visualMarkup('');
        node.querySelector('.key-main').textContent = '⏎';
        node.querySelector('.key-label').textContent = key.label;
        DIRS.forEach(function (dir) {
          node.querySelector('.dir-' + dir).textContent = ARROWS[dir];
        });
        node.setAttribute('aria-label',
          '回车键：点击在盲文与明文框插入换行，向上下左右滑动移动盲文输出光标；实体键盘回车为上屏');
        bindGesture(node, function (dir) {
          if (dir === 'tap') {
            engine.insertNewline();
            render();
          } else {
            moveOutputCursor(dir);
          }
        }, true);
      } else {
        node.innerHTML = visualMarkup(key.label);
        node.setAttribute('aria-label',
          '盲文键：中间 ' + key.cells.tap + '，左 ' + key.cells.left +
          '，上 ' + key.cells.up + '，右 ' + key.cells.right +
          '，下 ' + key.cells.down);
        bindGesture(node, function (dir) {
          var cell = key.cells[dir];
          if (cell) {
            engine.pressCell(cell);
            render();
          }
        }, true);
        keyNodes.push({ node: node, key: key });
      }
      el.keyboard.appendChild(node);
    });
  }

  // 盲文输出框一行能容纳的盲符数，用于回车键上/下滑跨行移动光标
  function rowStride() {
    var cells = el.brailleLine.querySelectorAll('.cell');
    if (!cells.length) return 1;
    var firstTop = cells[0].offsetTop;
    var count = 0;
    for (var i = 0; i < cells.length; i++) {
      if (cells[i].offsetTop === firstTop) count++;
      else break;
    }
    return count || 1;
  }

  function moveOutputCursor(dir) {
    var delta;
    if (dir === 'left') delta = -1;
    else if (dir === 'right') delta = 1;
    else if (dir === 'up') delta = -rowStride();
    else delta = rowStride();
    engine.moveCursor(delta);
    render();
  }

  function buildDiagram() {
    el.brailleDiagram.innerHTML = '';
    KEY_LAYOUT.forEach(function (key) {
      var node = document.createElement('div');
      node.className = 'key diagram-key';
      if (key.type === 'mode' || key.type === 'enter') {
        node.classList.add(key.type === 'mode' ? 'key-mode' : 'key-enter');
        node.innerHTML = visualMarkup(key.label);
        if (key.type === 'enter') {
          node.querySelector('.key-main').textContent = '⏎';
          DIRS.forEach(function (dir) {
            node.querySelector('.dir-' + dir).textContent = ARROWS[dir];
          });
        } else {
          node.querySelector('.key-main').textContent = '模式';
        }
      } else {
        node.innerHTML = visualMarkup(key.label);
        node.querySelector('.key-main').textContent = key.cells.tap;
        DIRS.forEach(function (dir) {
          node.querySelector('.dir-' + dir).textContent = key.cells[dir];
        });
      }
      el.brailleDiagram.appendChild(node);
    });
  }

  /* ---------------- 渲染 ---------------- */
  function profileLabel(cell) {
    var p = DATA.profiles[preferred];
    if (!p) return '';
    // 声母与韵母共用同一盲符时全部列出（如粤语 ⠛ → ng/ang）
    if (p.syllable) {
      var parts = [];
      var ini = p.syllable.initials && p.syllable.initials[cell];
      if (ini) parts.push(ini);
      var fin = p.syllable.finals && p.syllable.finals[cell];
      if (fin) {
        (Object.prototype.toString.call(fin) === '[object Array]' ? fin : [fin]).forEach(function (v) {
          if (parts.indexOf(v) < 0) parts.push(v);
        });
      }
      if (parts.length) return parts.join('/');
    }
    if (p.labels && p.labels[cell] !== undefined) {
      var label = p.labels[cell];
      return Object.prototype.toString.call(label) === '[object Array]' ? label.join('/') : label;
    }
    if (p.cells && p.cells[cell] !== undefined && p.cells[cell] !== null) {
      var value = p.cells[cell];
      return Object.prototype.toString.call(value) === '[object Array]' ? value.join('/') : value;
    }
    if (p.marks && p.marks[cell] !== undefined) return p.marks[cell];
    return '';
  }

  function displayCell(cell) {
    if (displayMode === 'braille') return cell;
    if (engine.modeCellText) {
      var modeText = engine.modeCellText(cell);
      if (modeText) return modeText;
    }
    return profileLabel(cell) || cell;
  }

  function renderKeyboard() {
    el.keyboard.classList.toggle('is-plaintext', displayMode === 'plaintext');
    keyNodes.forEach(function (item) {
      var key = item.key;
      var center = key.cells.tap;
      var main = item.node.querySelector('.key-main');
      var label = item.node.querySelector('.key-label');
      var centerText = displayCell(center);
      main.textContent = centerText;
      main.classList.toggle('is-long', centerText.length > 2);
      if (engine.numberMode && DATA.digits[center]) {
        label.textContent = DATA.digits[center];
      } else if (engine.greekMode && engine.greekCell(center)) {
        label.textContent = engine.greekCell(center);
      } else if (engine.capitalMode && engine.capitalCell(center)) {
        label.textContent = engine.capitalCell(center);
      } else {
        label.textContent = key.label;
      }
      DIRS.forEach(function (dir) {
        var dirText = displayCell(key.cells[dir]);
        var span = item.node.querySelector('.dir-' + dir);
        span.textContent = dirText;
        span.classList.toggle('is-long', dirText.length > 2);
      });
      item.node.title = '中[' + center + ']　左[' + key.cells.left +
        '] 上[' + key.cells.up + '] 右[' + key.cells.right +
        '] 下[' + key.cells.down + ']';
    });

    var current = DATA.profiles[preferred];
    var targets = modeTargets();
    modeNode.querySelector('.key-main').textContent = preferred;
    modeNode.querySelector('.key-label').textContent =
      '模式·' + preferred + '·' + (displayMode === 'plaintext' ? '明' : '盲');
    DIRS.forEach(function (dir) {
      var code = targets[dir];
      var span = modeNode.querySelector('.dir-' + dir);
      span.textContent = code ? code : '';
      span.title = code ? '滑动切换为' + DATA.profiles[code].name : '';
    });
    modeNode.title = '当前优先：' + current.name + '。点击切换明文/盲文；四向滑动切换优先语种。';
    modeNode.setAttribute('aria-label', modeNode.title);
  }

  function appendCaret() {
    var caret = document.createElement('span');
    caret.className = 'caret';
    caret.setAttribute('aria-hidden', 'true');
    el.brailleLine.appendChild(caret);
  }

  function renderBraille(view) {
    el.brailleLine.innerHTML = '';
    var parts = [];
    var i;
    function collect(str, pending) {
      for (var j = 0; j < str.length; j++) {
        var ch = str[j];
        parts.push(ch === '\n'
          ? { type: 'nl' }
          : { type: 'cell', ch: ch, pending: pending });
      }
    }
    collect(view.committedBraille, false);
    collect(view.buffer, true);
    if (!parts.length) {
      el.brailleLine.innerHTML = '<span class="placeholder">按下键盘输入盲符后，这里显示盲文字符串</span>';
      return;
    }
    var cursor = view.cursor;
    for (i = 0; i < parts.length; i++) {
      if (i === cursor) appendCaret();
      if (parts[i].type === 'nl') {
        var lb = document.createElement('span');
        lb.className = 'line-break';
        el.brailleLine.appendChild(lb);
      } else {
        var span = document.createElement('span');
        span.className = 'cell ' + (parts[i].pending ? 'is-pending' : 'is-done');
        span.textContent = parts[i].ch;
        el.brailleLine.appendChild(span);
      }
    }
    if (cursor >= parts.length) appendCaret();
  }

  function renderText(view) {
    el.textLine.innerHTML = '';
    if (!view.committedText && !view.preview) {
      el.textLine.innerHTML = '<span class="placeholder">候选区域选中上屏后，这里显示明文字符串</span>';
      return;
    }
    if (view.committedText) {
      el.textLine.appendChild(document.createTextNode(view.committedText));
    }
    if (view.preview) {
      var ghost = document.createElement('span');
      ghost.className = 'preview';
      ghost.textContent = view.preview;
      el.textLine.appendChild(ghost);
    }
    var caret = document.createElement('span');
    caret.className = 'caret';
    caret.setAttribute('aria-hidden', 'true');
    el.textLine.appendChild(caret);
  }

  function renderCandidates(view) {
    el.candidateList.innerHTML = '';
    if (!view.candidates.length) {
      el.candidateList.innerHTML = '<p class="empty">按下键盘输入盲符后，这里显示各语种候选</p>';
      return;
    }
    view.candidates.forEach(function (cand, index) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cand' +
        (index === view.selection ? ' is-active' : '') +
        (cand.kind === 'mark' ? ' is-mark' : '') +
        (cand.kind === 'number' ? ' is-number' : '') +
        (cand.undefined ? ' is-undefined' : '');
      btn.dataset.index = String(index);

      var main = document.createElement('span');
      main.className = 'cand-text';
      main.textContent = cand.kind === 'mark'
        ? cand.label
        : (cand.kind === 'number' ? '数字号' : (cand.text === ' ' ? '空格' : cand.text));
      btn.appendChild(main);

      if (cand.langs && cand.langs.length) {
        var badges = document.createElement('span');
        badges.className = 'cand-langs';
        cand.langs.forEach(function (code) {
          var b = document.createElement('span');
          b.className = 'badge';
          b.textContent = code;
          badges.appendChild(b);
        });
        btn.appendChild(badges);
      }

      if (cand.undefined) {
        var flag = document.createElement('span');
        flag.className = 'cand-flag';
        flag.textContent = '未定义';
        btn.appendChild(flag);
      }

      btn.addEventListener('click', function () { confirmSelection(index); });
      el.candidateList.appendChild(btn);
    });
  }

  // 朗读与音色两行提示
  function speechStatusLines() {
    var supported = systemTtsSupported();
    var hasLocal = hasLocalRecordings();
    var usable = enabledVoices();
    var source = voiceSource === 'local' ? '本地优先' : '系统优先';
    var local = '本地 ' + localCount(preferred) + ' 条';
    if (!supported && !hasLocal) {
      return {
        speech: '朗读：不可用（无系统语音合成，也无本地录音）',
        voice: '音色：' + source + ' · ' + local
      };
    }
    // 无系统语音合成时只能用本地录音，来源强制按本地计算
    if (!supported) source = '本地录音';
    if (!speechEnabled) {
      var voiceState;
      if (!supported) voiceState = '系统语音合成不可用';
      else if (!availableVoices.length) voiceState = '未检测到系统语音';
      else if (!usable.length) voiceState = '系统语音全部 ' + availableVoices.length + ' 个已停用';
      else if (usable.length < availableVoices.length) {
        voiceState = '系统语音可用 ' + usable.length + ' / ' + availableVoices.length + ' 个';
      } else voiceState = '系统语音可用 ' + usable.length + ' 个';
      return {
        speech: '朗读：已关闭（点击工具栏「朗读」开启）',
        voice: '音色：' + source + ' · ' + local + ' · ' + voiceState
      };
    }
    if (lastSpeech) {
      var content = lastSpeech.raw === lastSpeech.spoken
        ? lastSpeech.raw
        : lastSpeech.raw + ' → ' + lastSpeech.spoken;
      return {
        speech: '朗读：' + content,
        voice: '音色：' + lastSpeech.voiceName +
          (lastSpeech.voiceLang ? '（' + lastSpeech.voiceLang + '）' : '') +
          (lastSpeech.matched ? '' : ' · 非目标语种音色')
      };
    }
    if (!supported) {
      return {
        speech: '朗读：已开启（选词上屏时播放本地录音）',
        voice: '音色：本地录音 · ' + local + ' · 系统语音合成不可用'
      };
    }
    var voiceLine;
    if (!availableVoices.length) voiceLine = '系统未检测到语音';
    else if (!usable.length) voiceLine = '系统语音全部停用，请在「朗读语音」中启用至少一个';
    else if (usable.length < availableVoices.length) {
      voiceLine = '系统语音可用 ' + usable.length + ' / ' + availableVoices.length + ' 个';
    } else voiceLine = '系统语音可用 ' + usable.length + ' 个';
    return {
      speech: '朗读：已开启（选词上屏时朗读所选明文）',
      voice: '音色：' + source + ' · ' + local + ' · ' + voiceLine
    };
  }

  function renderStatus(view) {
    var p = DATA.profiles[preferred];
    var info = speechStatusLines();
    var lines = [
      info.speech,
      info.voice,
      '优先：' + p.name + '（' + preferred + '）'
    ];
    var extras = [];
    if (view.numberMode) extras.push('数字号已开启：按数字格输入数字，确认上屏，空格结束');
    if (view.greekMode) extras.push('希腊字母已开启：按 Greek (International) 字母格输入希腊字母，确认上屏，空格结束');
    if (view.capitalMode) extras.push('大写已开启：按字母格输入大写字母，确认上屏，空格结束');
    if (view.candidates.length) {
      extras.push('候选 ' + (view.selection + 1) + ' / ' + view.candidates.length);
      if (view.previewLabel) extras.push('回车上屏「' + view.previewLabel + '」');
    }
    if (notice) {
      extras.push(notice);
      notice = '';
    }
    if (extras.length) lines.push(extras.join(' · '));
    el.status.textContent = lines.join('\n');
  }

  function render() {
    if (engine.enabled.indexOf(preferred) < 0) setPreferred(engine.enabled[0]);
    var view = engine.view();
    syncLanguageChips();
    renderKeyboard();
    renderBraille(view);
    renderText(view);
    renderCandidates(view);
    renderStatus(view);
    el.btnLabels.classList.toggle('is-on', displayMode === 'plaintext');
    el.btnLabels.setAttribute('aria-pressed', displayMode === 'plaintext' ? 'true' : 'false');
    el.btnLabels.textContent = displayMode === 'plaintext' ? '明文' : '盲文';
    applyDiagram();
    el.btnSpeech.classList.toggle('is-on', speechEnabled);
    el.btnSpeech.setAttribute('aria-pressed', speechEnabled ? 'true' : 'false');
    // 系统语音合成与本地录音任一路径可用即可开启朗读
    var capable = speechCapable();
    el.btnSpeech.disabled = !capable;
    if (capable) el.btnSpeech.removeAttribute('title');
    else el.btnSpeech.title = '无系统语音合成，也没有本地录音';
    renderVoices();
  }

  // 朗读信息栏：仅在开启朗读时显示当前可用语音，可逐条停用/启用
  function renderVoices() {
    if (!el.voicePanel || !el.voiceList) return;
    if (!speechEnabled) {
      el.voicePanel.hidden = true;
      el.voiceList.innerHTML = '';
      el.voiceCount.textContent = '';
      voiceSignature = '';
      return;
    }
    el.voicePanel.hidden = false;
    syncVoiceSource();
    updateLocalLine();
    var usable = enabledVoices();
    el.voiceCount.textContent = usable.length === availableVoices.length
      ? availableVoices.length + ' 个'
      : '可用 ' + usable.length + ' / ' + availableVoices.length + ' 个';
    var sig = availableVoices.map(function (v) {
      return voiceKey(v) + '|' + (v.default ? 1 : 0) + '|' + (isVoiceDisabled(v) ? 1 : 0);
    }).join(';');
    if (sig === voiceSignature) return; // 语音列表未变化则不重建
    voiceSignature = sig;
    el.voiceList.innerHTML = '';
    if (!availableVoices.length) {
      el.voiceList.innerHTML = '<p class="empty">' +
        (systemTtsSupported() ? '系统未检测到可用语音' : '系统语音合成不可用，仅播放本地录音') +
        '</p>';
      return;
    }
    availableVoices.forEach(function (v) {
      var disabled = isVoiceDisabled(v);
      var row = document.createElement('div');
      row.className = 'voice-item' + (disabled ? ' is-disabled' : '');
      var name = document.createElement('span');
      name.className = 'voice-name';
      name.textContent = v.name;
      name.title = v.name;
      var lang = document.createElement('span');
      lang.className = 'voice-lang';
      lang.textContent = v.lang + (v.default ? ' · 默认' : '');
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'voice-toggle';
      toggle.textContent = disabled ? '启用' : '停用';
      toggle.title = disabled ? '点击启用该朗读音色' : '点击停用该朗读音色';
      toggle.setAttribute('aria-pressed', disabled ? 'false' : 'true');
      toggle.addEventListener('click', function () { toggleVoice(v); });
      row.appendChild(name);
      row.appendChild(lang);
      row.appendChild(toggle);
      el.voiceList.appendChild(row);
    });
  }

  function syncVoiceSource() {
    if (!el.voiceSourceBtns) return;
    var tts = systemTtsSupported();
    Array.prototype.forEach.call(el.voiceSourceBtns, function (btn) {
      // 无系统语音合成时禁用「系统」来源
      if (btn.dataset.source === 'system') {
        btn.disabled = !tts;
        if (tts) btn.removeAttribute('title');
        else btn.title = '当前浏览器不支持语音合成';
      }
      var on = btn.dataset.source === voiceSource;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function updateLocalLine() {
    if (!el.voiceLocal) return;
    el.voiceLocal.innerHTML =
      '<span>本地录音：当前语种 ' + localCount(preferred) +
      ' 条 · 全部 ' + (localStats.total || 0) + ' 条</span>' +
      '<a href="record.html" target="_self">去录制</a>';
  }

  /* ---------------- 上屏与朗读 ---------------- */
  var ZH_TONE_MARK = { 'ˉ': '1', 'ˊ': '2', 'ˇ': '3', 'ˋ': '4' };
  // 《国家通用盲文方案》10.2 声调省写：不带调的音节读的就是该声母类别省写的那个调
  // 10.2.1 声母 f 省写阴平；10.2.2 声母 p/m/t/n/h/q/ch/r/c 省写阳平（tóu 除外）；
  // 10.2.3 声母 b/d/l/g/k/j/x/zh/sh/z/s 省写去声；10.2.4 韵母自成音节省写去声
  var ZH_OMIT_BY_INITIAL = {
    'ㄈ': '1',
    'ㄆ': '2', 'ㄇ': '2', 'ㄊ': '2', 'ㄋ': '2', 'ㄏ': '2', 'ㄑ': '2', 'ㄔ': '2', 'ㄖ': '2', 'ㄘ': '2',
    'ㄅ': '4', 'ㄉ': '4', 'ㄌ': '4', 'ㄍ': '4', 'ㄎ': '4', 'ㄐ': '4', 'ㄒ': '4', 'ㄓ': '4', 'ㄕ': '4', 'ㄗ': '4', 'ㄙ': '4'
  };
  // 10.2.5 / 10.2.6：这几个韵母自成音节省写自身声调；ㄛ 全声调省写，无法唯一定调
  var ZH_OMIT_ZERO = { 'ㄧ': '1', 'ㄦ': '2', 'ㄨㄛ': '3', 'ㄧㄝ': '3', 'ㄧㄡ': '3', 'ㄛ': '' };
  // 省写调在按调表里找不到对应字时的兜底检索顺序
  var ZH_TONE_ORDER = ['1', '4', '2', '3'];

  // 不带调音节的省写声调；返回空串表示该音节没有固定的省写调（如 tóu、o 系列）
  function zhOmittedTone(base) {
    if (ZH_OMIT_ZERO.hasOwnProperty(base)) return ZH_OMIT_ZERO[base];
    if (base === 'ㄊㄡ') return '';
    var head = base.charAt(0);
    if (ZH_OMIT_BY_INITIAL.hasOwnProperty(head)) return ZH_OMIT_BY_INITIAL[head];
    if (/^[ㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩ]/.test(head)) return '4';
    return '';
  }

  // 注音 → 代表汉字：带调按该调取字；不带调先按省写声调取字，
  // 再按 阴平 → 去声 → 阳平 → 上声 兜底，最后回退不带调键（单字表）
  function zhReading(text) {
    var base = '';
    var tone = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (/[\u3105-\u3129]/.test(ch)) base += ch;
      else if (ZH_TONE_MARK[ch]) tone = ZH_TONE_MARK[ch];
    }
    if (!base) return text;
    var table = DATA.say.zh || {};
    var order = tone ? [tone] : [];
    var omitted = tone ? '' : zhOmittedTone(base);
    if (omitted && order.indexOf(omitted) < 0) order.push(omitted);
    for (var k = 0; k < ZH_TONE_ORDER.length; k++) {
      if (order.indexOf(ZH_TONE_ORDER[k]) < 0) order.push(ZH_TONE_ORDER[k]);
    }
    for (var j = 0; j < order.length; j++) {
      if (table[base + order[j]]) return table[base + order[j]];
    }
    return table[base] || base;
  }

  // 把待朗读文本换成 TTS 能读对的读音：注音/粤拼→代表汉字，标点→读音词
  function speechText(text, code) {
    var out = text;
    if (/[\u3105-\u3129]/.test(out)) {
      out = zhReading(out);
    } else {
      var yue = /^([a-z]+)[1-9]$/i.exec(out);
      if (yue) {
        var syllable = yue[1].toLowerCase();
        out = DATA.say.yue[syllable] || syllable; // 去掉声调数字，避免读出「一」
      } else if (code === 'yue' && /^[a-z]+$/i.test(out) && DATA.say.yue[out.toLowerCase()]) {
        out = DATA.say.yue[out.toLowerCase()];
      }
    }
    return punctuate(out, code);
  }

  // 标点替换成当前语种的读音词（缺失时回退英语读法）
  function punctuate(text, code) {
    var table = DATA.say.punct;
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      var map = table[ch];
      var word = map ? (map[code] || map.en) : '';
      out += word ? ' ' + word + ' ' : ch;
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  // 语音语言代码 → 语种代号（zh-HK/zh-MO 视为粤语；新增语种直接使用语言基码）
  function codeOfVoice(voice) {
    if (!voice || !voice.lang) return '';
    var lang = voice.lang.toLowerCase();
    var base = lang.split('-')[0];
    if (base === 'zh') return /-(hk|mo)$/.test(lang) ? 'yue' : 'zh';
    if (base === 'fil') return 'tl';
    if (base === 'nb' || base === 'nn') return 'no';
    return base;
  }

  // 单个语种对应的已安装语音：先精确匹配语言代码，再按同语系前缀匹配（跳过用户停用的音色）
  function matchVoice(code) {
    var target = (VOICE_LANGS[code] || code || '').toLowerCase();
    if (!target) return null;
    var base = target.split('-')[0];
    var usable = enabledVoices();
    var exact = usable.filter(function (v) {
      return (v.lang || '').toLowerCase() === target;
    });
    if (exact.length) return exact[0];
    var prefix = usable.filter(function (v) {
      return (v.lang || '').toLowerCase().indexOf(base) === 0;
    });
    return prefix[0] || null;
  }

  // 候选语种中优先「优先显示语种」，避免多语种候选落到无关语音（如法语读成英语）
  function pickVoice(langs) {
    var all = enabledVoices();
    if (!all.length) return { voice: null, lang: langs[0], matched: false };
    var order = langs.slice();
    var pi = order.indexOf(preferred);
    if (pi > 0) {
      order.splice(pi, 1);
      order.unshift(preferred);
    }
    for (var i = 0; i < order.length; i++) {
      var v = matchVoice(order[i]);
      if (v) return { voice: v, lang: order[i], matched: true };
    }
    // 没有对应语种语音：退回默认语音 / 中文语音 / 首个语音，保证仍有声音
    var fallback = null;
    for (var j = 0; j < all.length; j++) {
      if (all[j].default) { fallback = all[j]; break; }
    }
    if (!fallback) {
      var zh = all.filter(function (v) { return /^zh/i.test(v.lang || ''); });
      fallback = zh[0] || all[0];
    }
    return { voice: fallback, lang: order[0], matched: false };
  }

  // 缺少对应语种语音时只提示一次，避免每次上屏重复刷状态栏
  function warnVoice(code, voice) {
    if (!voice || voiceWarned[code]) return;
    voiceWarned[code] = true;
    var name = DATA.profiles[code] ? DATA.profiles[code].name
      : (code === DATA.greek.code ? DATA.greek.name : code);
    notice = '未安装' + name + '语音，暂用「' + voice.name + '」朗读';
  }

  function doSpeak(text, langs, tries) {
    if (!speechEnabled || !text || text === ' ' || !window.speechSynthesis) return;
    if (!langs || !langs.length) return;
    if (!availableVoices.length) loadVoices();
    // 语音列表异步加载：加载完成前不发起朗读，避免无语音时静默失败
    if (!availableVoices.length && tries < 20) {
      window.setTimeout(function () { doSpeak(text, langs, (tries || 0) + 1); }, 100);
      return;
    }
    // 系统有音色但全部被用户停用：不发声，状态行提示
    if (availableVoices.length && !enabledVoices().length) {
      lastSpeech = null;
      render();
      return;
    }
    var picked = pickVoice(langs);
    var voice = picked.voice;
    var langCode = picked.lang || langs[0];
    // 读音词跟随实际语音的语种：用英语音色时标点读成英语单词
    var sayCode = codeOfVoice(voice) || langCode;
    var spoken = speechText(text, sayCode);
    var utterance = new window.SpeechSynthesisUtterance(spoken);
    utterance.lang = VOICE_LANGS[langCode] || langCode;
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    utterance.rate = 0.95;
    lastSpeech = {
      raw: text,
      spoken: spoken,
      voiceName: voice ? voice.name : '浏览器默认音色',
      voiceLang: voice ? voice.lang : '',
      matched: picked.matched
    };
    render();
    utterance.onend = utterance.onerror = function (e) {
      var i = liveUtterances.indexOf(utterance);
      if (i >= 0) liveUtterances.splice(i, 1);
      // interrupted / canceled 是「上屏新候选时主动打断上一段」的正常结果，不算失败
      if (e && e.type === 'error' && e.error !== 'interrupted' && e.error !== 'canceled') {
        notice = '朗读失败：' + ((e.error) || '未知原因');
        render();
      }
    };
    liveUtterances.push(utterance); // 防止 Chrome GC 回收导致朗读中断
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch (e) {}
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(utterance);
    if (!picked.matched) warnVoice(langCode, voice);
    if (!availableVoices.length) {
      notice = '系统未检测到可用语音，朗读可能无声';
      render();
    }
  }

  function confirmSelection(index) {
    var cand = engine.confirm(index);
    if (cand && cand.kind === 'text') speakCandidate(cand.text, cand.langs);
    render();
  }

  // 盲文键面与示意图内容重复：盲文模式强制隐藏示意图，明文模式下才由按钮决定显隐
  function applyDiagram() {
    var canShow = displayMode === 'plaintext';
    var visible = canShow && showDiagram;
    el.diagramPanel.hidden = !visible;
    el.btnDiagram.disabled = !canShow;
    el.btnDiagram.textContent = visible ? '隐藏示意' : '示意图';
    el.btnDiagram.classList.toggle('is-on', visible);
    el.btnDiagram.setAttribute('aria-pressed', visible ? 'true' : 'false');
    el.btnDiagram.title = canShow
      ? '显示 / 隐藏盲文键盘示意图'
      : '盲文键面已直接显示键位，示意图自动隐藏';
  }

  function toggleDiagram() {
    if (displayMode !== 'plaintext') return;
    showDiagram = !showDiagram;
    applyDiagram();
  }

  /* ---------------- 全局按键 ---------------- */
  function bindGlobalKeys() {
    document.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        engine.moveSelection(-1);
        render();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        engine.moveSelection(1);
        render();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        confirmSelection();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        engine.backspace();
        render();
      } else if (e.key === 'Escape') {
        engine.clear();
        render();
      }
    });
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    el.langs = $('langs');
    el.keyboard = $('keyboard');
    el.brailleDiagram = $('brailleDiagram');
    el.keyboardHint = $('keyboardHint');
    el.brailleLine = $('brailleLine');
    el.textLine = $('textLine');
    el.candidateList = $('candidateList');
    el.status = $('status');
    el.candidateHint = $('candidateHint');
    el.btnLabels = $('btnLabels');
    el.btnDiagram = $('btnDiagram');
    el.btnSpeech = $('btnSpeech');
    el.diagramPanel = $('diagramPanel');
    el.voicePanel = $('voicePanel');
    el.voiceList = $('voiceList');
    el.voiceCount = $('voiceCount');
    el.themeSwitch = $('themeSwitch');
    el.regionSelect = $('regionSelect');
    el.voiceSourceBtns = document.querySelectorAll('#voiceSource .source-btn');
    el.voiceLocal = $('voiceLocal');

    loadDisabledVoices();
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') theme = saved;
    } catch (e) {}
    Array.prototype.forEach.call(el.themeSwitch.querySelectorAll('.theme-btn'), function (btn) {
      btn.addEventListener('click', function () { setTheme(btn.dataset.theme); });
    });
    applyTheme();

    // 音色来源偏好（内置音色暂不可用，按钮置灰）
    try {
      var savedSource = localStorage.getItem(VOICE_SOURCE_KEY);
      if (savedSource === 'local' || savedSource === 'system') voiceSource = savedSource;
    } catch (e) {}
    // 无系统语音合成时只能用本地录音
    if (!systemTtsSupported() && voiceSource === 'system') voiceSource = 'local';
    Array.prototype.forEach.call(el.voiceSourceBtns, function (btn) {
      if (btn.disabled) return;
      btn.addEventListener('click', function () { setVoiceSource(btn.dataset.source); });
    });

    // 恢复上次的优先显示语种：未启用则替换末位启用语种，保持键盘页与录制页一致
    try {
      var savedPreferred = localStorage.getItem(PREFERRED_KEY);
      if (savedPreferred && DATA.profiles[savedPreferred] && !DATA.profiles[savedPreferred].unsupported) {
        if (engine.enabled.indexOf(savedPreferred) < 0) {
          engine.enabled[engine.enabled.length - 1] = savedPreferred;
          engine.enabled.sort(function (a, b) {
            return DATA.order.indexOf(a) - DATA.order.indexOf(b);
          });
          engine.reset();
        }
        setPreferred(savedPreferred);
      }
    } catch (e) {}
    // 首次进入也要落盘，保证「音色录制」页默认语种与本页当前优先语种一致
    try { localStorage.setItem(PREFERRED_KEY, preferred); } catch (e) {}

    buildRegionOptions();
    if (el.regionSelect) {
      el.regionSelect.addEventListener('change', function () {
        applyRegionValue(el.regionSelect.value);
      });
    }

    $('btnBackspace').addEventListener('click', function () {
      engine.backspace();
      render();
    });
    $('btnClear').addEventListener('click', function () {
      engine.clear();
      render();
    });
    el.btnLabels.addEventListener('click', function () {
      displayMode = displayMode === 'plaintext' ? 'braille' : 'plaintext';
      render();
    });
    el.btnDiagram.addEventListener('click', toggleDiagram);
    // 有本地录音时即使浏览器不支持语音合成也可开启朗读
    el.btnSpeech.addEventListener('click', function () {
      speechEnabled = !speechEnabled;
      lastSpeech = null;
      speechSeq += 1;
      if (!speechEnabled) {
        try { window.speechSynthesis.cancel(); } catch (e) {}
        stopAudio();
      } else if (systemTtsSupported()) {
        loadVoices();
      }
      render();
    });

    buildLanguageChips();
    buildKeyboard();
    buildDiagram();
    bindGlobalKeys();
    applyDiagram();
    render();
    refreshLocalStats();
    window.addEventListener('focus', refreshLocalStats);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
