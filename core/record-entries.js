/*
 * 枚举某语种「可能候选上屏」的全部符号组合
 *   与引擎同源：把码表里的格串送进 BrailleEngine，取确认上屏的明文，
 *   因此录制条目与实际输入法上屏内容完全一致（zh/yue 含声调）。
 *   结果：{ code, name, supported, groups: [{ key, title, items: [{ text, cells }] }], total }
 */
(function (global) {
  'use strict';

  var DATA = global.BRAILLE_DATA;
  var GROUP_ORDER = [
    'initials', 'finals', 'finals-tone', 'syllables', 'syllables-tone',
    'cells', 'sequences', 'capital', 'greek', 'digits'
  ];
  var cache = {};

  function probeFor(code) {
    var probe = new global.BrailleEngine({ enabled: [code] });
    probe.preferred = code;
    return probe;
  }

  function arr(value) {
    if (value === undefined || value === null) return [];
    return Object.prototype.toString.call(value) === '[object Array]' ? value : [value];
  }

  // 取该格串下「消耗格数最多」的一组明文，即回车/点选实际会上屏的内容
  function textsFor(probe, code, cells) {
    if (!cells) return [];
    probe.buffer = cells;
    probe.cache = null;
    var list = probe.candidates();
    var best = -1;
    var texts = [];
    for (var i = 0; i < list.length; i++) {
      var cand = list[i];
      if (cand.kind !== 'text' || cand.undefined) continue;
      if (!cand.langs || cand.langs.indexOf(code) < 0) continue;
      if (cand.to > best) {
        best = cand.to;
        texts = [cand.text];
      } else if (cand.to === best && texts.indexOf(cand.text) < 0) {
        texts.push(cand.text);
      }
    }
    return texts;
  }

  var ENTERING_FINAL = /[ptk]$/;

  // 粤拼：声母 + 韵母 + 声调数字（入声韵尾默认第 7 声）
  function yueExpected(probe, initial, finalText, toneCell) {
    var entering = ENTERING_FINAL.test(finalText);
    var digit = entering ? '7' : '1';
    if (toneCell) {
      var marked = probe.yueTone(toneCell, entering);
      if (marked) digit = marked;
    }
    return initial + finalText + digit;
  }

  function build(code) {
    if (cache[code]) return cache[code];
    var profile = DATA.profiles[code];
    if (!profile) {
      return { code: code, name: code, supported: false, groups: [], total: 0 };
    }

    var groups = [];
    var groupIndex = {};
    var seen = {};
    var probe = probeFor(code);

    function group(key, title) {
      if (!groupIndex[key]) {
        groupIndex[key] = { key: key, title: title, items: [] };
        groups.push(groupIndex[key]);
      }
      return groupIndex[key];
    }

    // 同一明文只保留一条（不同格串可能上屏同一字符），空方不入表
    function add(key, title, cells, texts) {
      if (!texts || !texts.length) return;
      var g = group(key, title);
      texts.forEach(function (text) {
        if (!text || text === ' ' || seen[text]) return;
        seen[text] = true;
        g.items.push({ text: text, cells: cells });
      });
    }

    // 只收录引擎确实会上屏的期望文本，避免把同格串下的其它候选混进本组
    function addExpected(key, title, cells, expected) {
      if (!expected || !expected.length) return;
      var texts = textsFor(probe, code, cells);
      var picked = [];
      expected.forEach(function (text) {
        if (text && texts.indexOf(text) >= 0 && picked.indexOf(text) < 0) picked.push(text);
      });
      add(key, title, cells, picked);
    }

    var s = profile.syllable;
    if (s) {
      var initCells = Object.keys(s.initials || {});
      var finalCells = Object.keys(s.finals || {});
      var toneCells = Object.keys(s.tones || {});
      var isYue = code === 'yue';

      // 粤语声母不能单独成音节，故只在汉语注音中列出单独声母
      if (!isYue) {
        initCells.forEach(function (ic) {
          addExpected('initials', '声母', ic, arr(s.initials[ic]));
        });
      }
      finalCells.forEach(function (fc) {
        addExpected('finals', '韵母', fc, arr(s.finals[fc]).map(function (f) {
          return isYue ? yueExpected(probe, '', f, '') : f;
        }));
      });
      finalCells.forEach(function (fc) {
        arr(s.finals[fc]).forEach(function (f) {
          toneCells.forEach(function (tc) {
            var expected = isYue
              ? yueExpected(probe, '', f, tc)
              : f + (s.tones[tc] || '');
            addExpected('finals-tone', '零声母带声调', fc + tc, [expected]);
          });
        });
      });
      initCells.forEach(function (ic) {
        finalCells.forEach(function (fc) {
          var expected = arr(s.finals[fc]).map(function (f) {
            if (isYue) return yueExpected(probe, s.initials[ic], f, '');
            return (s.combos && s.combos[ic + fc]) || (s.initials[ic] + f);
          });
          addExpected('syllables', '音节', ic + fc, expected);
        });
      });
      initCells.forEach(function (ic) {
        finalCells.forEach(function (fc) {
          var base = arr(s.finals[fc]).map(function (f) {
            return (s.combos && s.combos[ic + fc]) || (s.initials[ic] + f);
          });
          toneCells.forEach(function (tc) {
            var expected = arr(s.finals[fc]).map(function (f, index) {
              if (isYue) return yueExpected(probe, s.initials[ic], f, tc);
              return base[index] + (s.tones[tc] || '');
            });
            addExpected('syllables-tone', '带声调音节', ic + fc + tc, expected);
          });
        });
      });
    }

    if (profile.cells) {
      Object.keys(profile.cells).forEach(function (cell) {
        add('cells', '字母与符号', cell, arr(profile.cells[cell]));
      });
    }
    if (profile.sequences) {
      Object.keys(profile.sequences).forEach(function (cells) {
        add('sequences', '多格组合', cells, arr(profile.sequences[cells]));
      });
    }

    var marks = profile.marks || {};
    // 大写号 / 希腊字母标记的格位（如 zh 的 ⠠、⠨），条目格串需带上前置标记才与实际输入一致
    function markerSign(word) {
      var keys = Object.keys(marks);
      for (var i = 0; i < keys.length; i++) {
        if (String(marks[keys[i]]).indexOf(word) >= 0) return keys[i];
      }
      return '';
    }
    var hasCapital = Object.keys(marks).some(function (k) {
      return String(marks[k]).indexOf('大写') >= 0;
    });
    if (hasCapital) {
      var capitalSign = markerSign('大写');
      var capProbe = probeFor(code);
      capProbe.capitalMode = true;
      capProbe.capitalLang = code;
      // 汉语/yue 的大写号输出英语式大写字母（engine.capitalCell 取 en 码表），故按 en 码表枚举
      var capMap = (code === 'zh' || code === 'yue')
        ? (DATA.profiles.en && DATA.profiles.en.cells)
        : profile.cells;
      Object.keys(capMap || {}).forEach(function (cell) {
        var up = capProbe.capitalCell(cell);
        if (up && up.length === 1) add('capital', '大写字母', capitalSign + cell, [up]);
      });
    }

    var hasGreek = Object.keys(marks).some(function (k) {
      return String(marks[k]).indexOf('希腊') >= 0;
    });
    if (hasGreek && DATA.greek && DATA.greek.cells) {
      var greekSign = markerSign('希腊');
      Object.keys(DATA.greek.cells).forEach(function (cell) {
        add('greek', '希腊字母', greekSign + cell, [DATA.greek.cells[cell]]);
      });
    }

    // 数字号统一为 DATA.numberSign（⠼），与键盘上先按数字号再按数字的输入一致
    Object.keys(DATA.digits || {}).forEach(function (cell) {
      add('digits', '数字', (DATA.numberSign || '⠼') + cell, [DATA.digits[cell]]);
    });

    groups = groups.filter(function (g) { return g.items.length; });
    groups.sort(function (a, b) {
      return GROUP_ORDER.indexOf(a.key) - GROUP_ORDER.indexOf(b.key);
    });

    var total = 0;
    groups.forEach(function (g) { total += g.items.length; });

    var result = {
      code: code,
      name: profile.name,
      supported: !profile.unsupported,
      groups: groups,
      total: total
    };
    cache[code] = result;
    return result;
  }

  global.BrailleRecordEntries = { build: build };
})(window);
