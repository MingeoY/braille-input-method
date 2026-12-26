/*
 * 盲文混合输入引擎（无 DOM / 无平台 API）
 *   buffer          未上屏的盲文格串
 *   committed       已上屏片段 [{text, cells}]
 *   candidates()    按「消耗格数 → 类型 → 支持语种数 → 语种顺序」排序
 * 合并规则：消耗区间相同且输出文本/语义相同才合并，语种取并集。
 */
(function (global) {
  'use strict';

  var DATA = global.BRAILLE_DATA;
  var KIND_RANK = { number: 0, text: 1, mark: 2 };
  var ENTERING_FINAL = /[ptk]$/;

  function Engine(options) {
    options = options || {};
    this.enabled = options.enabled ? options.enabled.slice(0, 5) : DATA.order.slice(0, 5);
    this.buffer = '';
    this.committed = [];
    this.numberMode = false;
    this.greekMode = false;
    this.greekLang = '';
    this.capitalMode = false;
    this.capitalLang = '';
    this.modeSign = ''; // 进入数字/希腊/大写模式时所按的前置点位（如 ⠼、⠨、⠠），上屏时随首个符号一起保留
    this.selection = 0;
    this.cache = null;
    this.cursor = -1; // -1 表示置于盲文输出末尾
    this.preferred = this.enabled[0];
    this.selectionExplicit = false; // 用户是否用方向键显式选过候选
  }

  Engine.prototype = {
    /* ---------- 语种 ---------- */
    setEnabled: function (codes) {
      this.enabled = codes.slice();
      this.reset();
    },

    toggleLanguage: function (code) {
      var i = this.enabled.indexOf(code);
      if (i >= 0) {
        if (this.enabled.length === 1) return false;
        this.enabled.splice(i, 1);
      } else {
        if (this.enabled.length >= 5) return false;
        this.enabled.push(code);
        this.enabled.sort(function (a, b) {
          return DATA.order.indexOf(a) - DATA.order.indexOf(b);
        });
      }
      this.reset();
      return true;
    },

    setPreferred: function (code) {
      if (this.enabled.indexOf(code) < 0) return false;
      this.preferred = code;
      this.selectionExplicit = false;
      this.selection = 0;
      this.cache = null;
      return true;
    },

    /* ---------- 输入 ---------- */
    pressCell: function (cell) {
      var mode = this.activeMode();
      if (mode) {
        var mapped = '';
        if (mode === 'number') mapped = DATA.digits[cell] || '';
        else if (mode === 'greek') mapped = this.greekCell(cell);
        else mapped = this.capitalCell(cell);
        if (mapped) {
          // 模式内输入先进入候选区待上屏，确认后才提交并触发朗读
          this.buffer += cell;
          this.reset();
          return;
        }
        this.flushModeBuffer();
        this.exitModes();
        if (cell === DATA.space) {
          this.committed.push({ text: ' ', cells: cell });
          this.reset();
          return;
        }
      }
      this.buffer += cell;
      this.reset();
    },

    activeMode: function () {
      if (this.numberMode) return 'number';
      if (this.greekMode) return 'greek';
      if (this.capitalMode) return 'capital';
      return '';
    },

    exitModes: function () {
      this.numberMode = false;
      this.greekMode = false;
      this.greekLang = '';
      this.capitalMode = false;
      this.capitalLang = '';
      this.modeSign = '';
    },

    decodeModeBuffer: function () {
      var out = '';
      // 缓冲区开头可能是模式前置点位，解码时跳过
      var start = (this.modeSign && this.buffer.slice(0, this.modeSign.length) === this.modeSign)
        ? this.modeSign.length
        : 0;
      for (var i = start; i < this.buffer.length; i++) {
        var ch = this.buffer.charAt(i);
        if (this.numberMode) {
          if (!DATA.digits[ch]) return '';
          out += DATA.digits[ch];
        } else if (this.greekMode) {
          var gk = this.greekCell(ch);
          if (!gk) return '';
          out += gk;
        } else if (this.capitalMode) {
          var up = this.capitalCell(ch);
          if (!up) return '';
          out += up;
        }
      }
      return out;
    },

    flushModeBuffer: function () {
      if (!this.buffer) {
        this.modeSign = '';
        return;
      }
      var text = this.decodeModeBuffer();
      if (text) this.committed.push({ text: text, cells: this.buffer });
      this.buffer = '';
      this.modeSign = '';
    },

    backspace: function () {
      if (this.buffer.length) {
        this.buffer = this.buffer.slice(0, -1);
        if (!this.buffer) this.modeSign = '';
        this.reset();
        return;
      }
      if (this.committed.length) {
        this.committed.pop();
        this.reset();
      }
    },

    clear: function () {
      this.buffer = '';
      this.committed = [];
      this.exitModes();
      this.reset();
    },

    moveSelection: function (delta) {
      var list = this.candidates();
      if (!list.length) return;
      var next = this.selection + delta;
      if (next < 0) next = 0;
      if (next > list.length - 1) next = list.length - 1;
      this.selection = next;
      this.selectionExplicit = true;
    },

    moveCursor: function (delta) {
      var total = this.committedBrailleLength() + this.buffer.length;
      if (this.cursor < 0) this.cursor = total;
      var next = this.cursor + delta;
      if (next < 0) next = 0;
      if (next > total) next = total;
      this.cursor = next;
    },

    committedBrailleLength: function () {
      var len = 0;
      for (var i = 0; i < this.committed.length; i++) {
        len += this.committed[i].cells.length;
      }
      return len;
    },

    confirm: function (index) {
      var list = this.candidates();
      var cand = list[index === undefined ? this.selection : index];
      if (!cand) return null;

      if (cand.kind === 'number') {
        this.numberMode = true;
        this.greekMode = false;
        this.greekLang = '';
        this.capitalMode = false;
        this.capitalLang = '';
        this.keepModeSign(cand.to);
        return cand;
      }
      if (cand.kind === 'mark') {
        var label = cand.label || '';
        if (label.indexOf('希腊') >= 0) {
          this.greekMode = true;
          this.greekLang = this.pickCapitalLang(cand);
          this.numberMode = false;
          this.capitalMode = false;
          this.capitalLang = '';
        } else if (label.indexOf('大写') >= 0) {
          this.capitalMode = true;
          this.capitalLang = this.pickCapitalLang(cand);
          this.numberMode = false;
          this.greekMode = false;
          this.greekLang = '';
        }
        this.keepModeSign(cand.to);
        return cand;
      }
      this.commitText(cand.text, this.buffer.slice(0, cand.to));
      this.consume(cand.to);
      // 模式内首个符号已连同前置点位一起上屏，后续符号不再重复点位
      if (this.activeMode()) this.modeSign = '';
      return cand;
    },

    // 进入数字/希腊/大写模式：把前置点位留在缓冲区，随首个符号一起上屏
    keepModeSign: function (count) {
      this.modeSign = this.buffer.slice(0, count);
      this.buffer = this.modeSign;
      this.reset();
    },

    insertNewline: function () {
      this.commitText('\n', '\n');
    },

    /* ---------- 内部 ---------- */
    commitText: function (text, cells) {
      this.committed.push({ text: text, cells: cells });
      this.reset();
    },

    consume: function (count) {
      this.buffer = this.buffer.slice(count);
      this.reset();
    },

    reset: function () {
      this.selection = 0;
      this.selectionExplicit = false;
      this.cache = null;
      this.cursor = -1;
    },

    /* ---------- 模式映射：数字号 / 希腊字母标记 / 大写号 ---------- */
    greekCell: function (cell) {
      var p = DATA.greek;
      var value = p && p.cells && p.cells[cell];
      if (Object.prototype.toString.call(value) === '[object Array]') value = value[0];
      return typeof value === 'string' && value ? value : '';
    },

    pickCapitalLang: function (cand) {
      var langs = cand && cand.langs ? cand.langs : [];
      if (langs.indexOf(this.preferred) >= 0) return this.preferred;
      return langs[0] || this.preferred;
    },

    capitalCell: function (cell) {
      var code = this.capitalLang || this.preferred;
      var map;
      if (code === 'zh' || code === 'yue') {
        // 汉语大写号为英语式大写拉丁字母（含 w：⠺）
        map = DATA.profiles.en && DATA.profiles.en.cells;
      } else {
        var p = DATA.profiles[code];
        map = p && p.cells;
      }
      if (!map) return '';
      var value = map[cell];
      if (Object.prototype.toString.call(value) === '[object Array]') value = value[0];
      if (typeof value !== 'string' || value.length !== 1) return '';
      var upper = value.toUpperCase();
      if (upper === value.toLowerCase()) return ''; // 非字母（标点等）不进入大写模式
      return upper;
    },

    modeCellText: function (cell) {
      if (this.numberMode && DATA.digits[cell]) return DATA.digits[cell];
      if (this.greekMode) return this.greekCell(cell);
      if (this.capitalMode) return this.capitalCell(cell);
      return '';
    },

    candidates: function () {
      if (!this.cache) this.cache = this.build();
      return this.cache;
    },

    build: function () {
      var buffer = this.buffer;
      if (!buffer) return [];

      // 数字号 / 希腊字母 / 大写模式：整段待上屏文本作为一个候选
      if (this.numberMode || this.greekMode || this.capitalMode) {
        var modeText = this.decodeModeBuffer();
        if (!modeText) return [];
        var modeLang = this.numberMode
          ? this.preferred
          : (this.greekMode
            ? (this.greekLang || this.preferred)
            : (this.capitalLang || this.preferred));
        return [{
          kind: 'text',
          text: modeText,
          to: buffer.length,
          lang: modeLang,
          langs: [modeLang],
          order: 0
        }];
      }

      var result = [];
      var self = this;
      var i;

      function push(cand) {
        cand.langs = cand.langs || [cand.lang];
        cand.order = cand.order === undefined ? 99 : cand.order;
        result.push(cand);
      }

      // 数字号：所有启用语种共用同一语义
      if (buffer[0] === DATA.numberSign) {
        push({
          kind: 'number',
          text: '',
          label: '数字号',
          to: 1,
          langs: this.enabled.slice(),
          order: 0
        });
      }

      for (i = 0; i < this.enabled.length; i++) {
        var code = this.enabled[i];
        var profile = DATA.profiles[code];
        if (!profile) continue;

        if (profile.syllable) {
          if (code === 'yue') {
            this.collectYue(profile, i, buffer, push);
          } else {
            this.collectSyllable(profile, code, i, buffer, push);
          }
        }
        if (profile.sequences) {
          this.collectSequences(profile, code, i, buffer, push);
        }

        var cell = buffer[0];
        var cellValue = profile.cells && profile.cells[cell];
        if (cellValue !== undefined && cellValue !== null) {
          // 同一格有多个合法输出时（如西语 ⠢ = ¿/?、日语 ⠖ = ヱ/！）全部列为候选
          var cellTexts = Object.prototype.toString.call(cellValue) === '[object Array]'
            ? cellValue : [cellValue];
          cellTexts.forEach(function (text) {
            push({
              kind: 'text',
              text: text,
              to: 1,
              lang: code,
              langs: [code],
              order: i
            });
          });
        }
        // ja 等语种的 marks 全是变音前缀：单独输入不进候选，待后续假名组合
        if (profile.marks && profile.marks[cell] && profile.standaloneMarks !== false) {
          push({
            kind: 'mark',
            text: '',
            label: profile.marks[cell],
            to: 1,
            lang: code,
            langs: [code],
            order: i
          });
        }
      }

      result = this.merge(result);
      result.sort(function (a, b) {
        if (b.to !== a.to) return b.to - a.to;
        if (KIND_RANK[a.kind] !== KIND_RANK[b.kind]) {
          return KIND_RANK[a.kind] - KIND_RANK[b.kind];
        }
        if (b.langs.length !== a.langs.length) return b.langs.length - a.langs.length;
        return a.order - b.order;
      });

      // 所有语种都未定义时，回显盲符本身，避免无法继续输入
      if (!result.length) {
        result.push({
          kind: 'text',
          text: buffer[0],
          to: 1,
          langs: [],
          order: 99,
          undefined: true
        });
      }
      return result;
    },

    merge: function (list) {
      var map = {};
      var out = [];
      list.forEach(function (cand) {
        var key = cand.kind + '|' + cand.to + '|' + (cand.text || cand.label || '');
        var found = map[key];
        if (!found) {
          map[key] = cand;
          out.push(cand);
          return;
        }
        cand.langs.forEach(function (code) {
          if (found.langs.indexOf(code) < 0) found.langs.push(code);
        });
        if (cand.order < found.order) found.order = cand.order;
      });
      return out;
    },

    /* zh：声母 + 韵母 + 声调；组合表优先于直接拼接 */
    collectSyllable: function (profile, code, order, buffer, push) {
      var s = profile.syllable;
      var tones = s.tones || {};
      var c = buffer[0];
      var n = buffer[1];
      var t = buffer[2];
      var base;
      var to;
      var tone;
      var to2;
      var tone2;

      // 声母可单独成候选（不搭配韵母也能输入）；组合音在下方 initial+final 分支给出
      if (s.initials[c]) {
        push({ kind: 'text', text: s.initials[c], to: 1, lang: code, order: order });
      }

      if (s.initials[c] && n && s.finals[n]) {
        base = (s.combos && s.combos[c + n]) || (s.initials[c] + s.finals[n]);
        to = 2;
        tone = '';
        if (t && tones[t]) {
          tone = tones[t];
          to = 3;
        }
        push({ kind: 'text', text: base + tone, to: to, lang: code, order: order });
      }

      // 零声母音节：韵母可独立成音节
      if (s.finals[c]) {
        to2 = 1;
        tone2 = '';
        if (n && tones[n]) {
          tone2 = tones[n];
          to2 = 2;
        }
        push({ kind: 'text', text: s.finals[c] + tone2, to: to2, lang: code, order: order });
      }
    },

    /* yue：声母 + 韵母 + 声调数字；入声由韵尾判断 */
    collectYue: function (profile, order, buffer, push) {
      var s = profile.syllable;
      var c = buffer[0];
      var n = buffer[1];
      var t = buffer[2];
      var self = this;

      function emit(initial, finalText, toneCell) {
        var entering = ENTERING_FINAL.test(finalText);
        var digit = entering ? '7' : '1';
        var to = 2;
        var marked;
        if (toneCell) {
          marked = self.yueTone(toneCell, entering);
          if (marked) {
            digit = marked;
            to = 3;
          }
        }
        push({
          kind: 'text',
          text: initial + finalText + digit,
          to: to,
          lang: 'yue',
          order: order
        });
      }

      if (s.initials[c] && n && s.finals[n]) {
        s.finals[n].forEach(function (f) {
          emit(s.initials[c], f, t || null);
        });
      }

      if (s.finals[c]) {
        s.finals[c].forEach(function (f) {
          var entering = ENTERING_FINAL.test(f);
          var digit;
          var to;
          if (n && self.yueTone(n, entering)) {
            digit = self.yueTone(n, entering);
            to = 2;
          } else {
            digit = entering ? '7' : '1';
            to = 1;
          }
          push({
            kind: 'text',
            text: f + digit,
            to: to,
            lang: 'yue',
            order: order
          });
        });
      }
    },

    yueTone: function (cell, entering) {
      if (cell === '⠄') return entering ? '9' : '4';
      if (cell === '⠐') return entering ? '8' : null;
      return DATA.profiles.yue.syllable.tones[cell] || null;
    },

    /* ja 等固定多格组合 */
    collectSequences: function (profile, code, order, buffer, push) {
      var seqs = profile.sequences;
      for (var len = 4; len >= 2; len--) {
        var key = buffer.slice(0, len);
        if (key.length < len) continue;
        var value = seqs[key];
        if (value === undefined) continue;
        var texts = Object.prototype.toString.call(value) === '[object Array]'
          ? value : [value];
        texts.forEach(function (text) {
          push({ kind: 'text', text: text, to: len, lang: code, order: order });
        });
      }
    },

    /* ---------- 投影 ---------- */
    view: function () {
      var list = this.candidates();
      if (this.selection > list.length - 1) this.selection = Math.max(0, list.length - 1);
      // 未显式选择其它语种时，默认高亮/上屏「优先显示语种」的候选
      if (!this.selectionExplicit) {
        for (var k = 0; k < list.length; k++) {
          if (list[k].langs && list[k].langs.indexOf(this.preferred) >= 0) {
            this.selection = k;
            break;
          }
        }
      }
      var selected = list[this.selection] || null;
      var committedText = '';
      var committedBraille = '';
      for (var i = 0; i < this.committed.length; i++) {
        committedText += this.committed[i].text;
        committedBraille += this.committed[i].cells;
      }
      var total = committedBraille.length + this.buffer.length;
      if (this.cursor < 0 || this.cursor > total) this.cursor = total;
      return {
        committedText: committedText,
        committedBraille: committedBraille,
        buffer: this.buffer,
        numberMode: this.numberMode,
        greekMode: this.greekMode,
        capitalMode: this.capitalMode,
        capitalLang: this.capitalLang,
        candidates: list,
        selection: this.selection,
        cursor: this.cursor,
        preview: selected && selected.kind === 'text' ? selected.text : '',
        previewLabel: selected ? (selected.text || selected.label) : ''
      };
    }
  };

  global.BrailleEngine = Engine;
  global.BRAILLE_DATA = DATA;
})(window);
