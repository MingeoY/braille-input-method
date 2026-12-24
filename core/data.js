/*
 * 盲文码表数据（运行时，无 DOM 依赖）
 * 来源：world-braille-usage-third-edition.pdf，多国复用章节核对稿
 * 说明：
 *   - cells：单格输出；null 或缺失表示该码表不使用此格
 *   - marks：有语义但无字面输出的格（如大写标记）
 *   - syllable：需要按「声母 + 韵母 + 声调」组合的语种（zh、yue）
 *   - sequences：固定多格组合（ja 的浊音/拗音等）
 */
(function (global) {
  'use strict';

  // 数字号统一为 ⠼，数字 1–0 与拉丁字母同为 ⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚
  var DIGITS = {
    '⠁': '1', '⠃': '2', '⠉': '3', '⠙': '4', '⠑': '5',
    '⠋': '6', '⠛': '7', '⠓': '8', '⠊': '9', '⠚': '0'
  };

  var ZH_INITIALS = {
    '⠃': 'ㄅ', '⠏': 'ㄆ', '⠍': 'ㄇ', '⠋': 'ㄈ',
    '⠙': 'ㄉ', '⠞': 'ㄊ', '⠝': 'ㄋ', '⠇': 'ㄌ',
    '⠛': 'ㄍ', '⠅': 'ㄎ', '⠓': 'ㄏ',
    '⠌': 'ㄓ', '⠟': 'ㄔ', '⠱': 'ㄕ', '⠚': 'ㄖ',
    '⠵': 'ㄗ', '⠉': 'ㄘ', '⠎': 'ㄙ'
  };

  var ZH_FINALS = {
    '⠔': 'ㄚ', '⠢': 'ㄜ', '⠊': 'ㄧ', '⠥': 'ㄨ', '⠬': 'ㄩ', '⠗': 'ㄦ',
    '⠪': 'ㄞ', '⠖': 'ㄠ', '⠮': 'ㄟ', '⠷': 'ㄡ',
    '⠫': 'ㄧㄚ', '⠜': 'ㄧㄠ', '⠑': 'ㄧㄝ', '⠳': 'ㄧㄡ',
    '⠿': 'ㄨㄚ', '⠽': 'ㄨㄞ', '⠺': 'ㄨㄟ', '⠕': 'ㄨㄛ', '⠾': 'ㄩㄝ',
    '⠧': 'ㄢ', '⠦': 'ㄤ', '⠴': 'ㄣ', '⠼': 'ㄥ',
    '⠩': 'ㄧㄢ', '⠭': 'ㄧㄤ', '⠣': 'ㄧㄣ', '⠡': 'ㄧㄥ',
    '⠻': 'ㄨㄢ', '⠶': 'ㄨㄤ', '⠒': 'ㄨㄣ', '⠲': 'ㄨㄥ',
    '⠯': 'ㄩㄢ', '⠸': 'ㄩㄣ', '⠹': 'ㄩㄥ'
  };

  var ZH_TONES = { '⠁': 'ˉ', '⠂': 'ˊ', '⠄': 'ˇ', '⠆': 'ˋ' };

  // 韵母变音（ㄜ→ㄛ）与声母腭化（ㄍㄎㄏ→ㄐㄑㄒ）
  var ZH_COMBOS = {
    '⠃⠢': 'ㄅㄛ', '⠏⠢': 'ㄆㄛ', '⠍⠢': 'ㄇㄛ', '⠋⠢': 'ㄈㄛ',
    '⠛⠊': 'ㄐㄧ', '⠛⠫': 'ㄐㄧㄚ', '⠛⠑': 'ㄐㄧㄝ', '⠛⠜': 'ㄐㄧㄠ',
    '⠛⠳': 'ㄐㄧㄡ', '⠛⠩': 'ㄐㄧㄢ', '⠛⠣': 'ㄐㄧㄣ', '⠛⠭': 'ㄐㄧㄤ',
    '⠛⠡': 'ㄐㄧㄥ', '⠛⠬': 'ㄐㄩ', '⠛⠾': 'ㄐㄩㄝ', '⠛⠯': 'ㄐㄩㄢ',
    '⠛⠸': 'ㄐㄩㄣ', '⠛⠹': 'ㄐㄩㄥ',
    '⠅⠊': 'ㄑㄧ', '⠅⠫': 'ㄑㄧㄚ', '⠅⠑': 'ㄑㄧㄝ', '⠅⠜': 'ㄑㄧㄠ',
    '⠅⠳': 'ㄑㄧㄡ', '⠅⠩': 'ㄑㄧㄢ', '⠅⠣': 'ㄑㄧㄣ', '⠅⠭': 'ㄑㄧㄤ',
    '⠅⠡': 'ㄑㄧㄥ', '⠅⠬': 'ㄑㄩ', '⠅⠾': 'ㄑㄩㄝ', '⠅⠯': 'ㄑㄩㄢ',
    '⠅⠸': 'ㄑㄩㄣ', '⠅⠹': 'ㄑㄩㄥ',
    '⠓⠊': 'ㄒㄧ', '⠓⠫': 'ㄒㄧㄚ', '⠓⠑': 'ㄒㄧㄝ', '⠓⠜': 'ㄒㄧㄠ',
    '⠓⠳': 'ㄒㄧㄡ', '⠓⠩': 'ㄒㄧㄢ', '⠓⠣': 'ㄒㄧㄣ', '⠓⠭': 'ㄒㄧㄤ',
    '⠓⠡': 'ㄒㄧㄥ', '⠓⠬': 'ㄒㄩ', '⠓⠾': 'ㄒㄩㄝ', '⠓⠯': 'ㄒㄩㄢ',
    '⠓⠸': 'ㄒㄩㄣ', '⠓⠹': 'ㄒㄩㄥ'
  };

  // 粤语：原表声母 → LSHK 粤拼
  var YUE_INITIALS = {
    '⠋': 'f', '⠓': 'h', '⠅': 'g', '⠗': 'k', '⠇': 'l', '⠍': 'm', '⠝': 'n',
    '⠏': 'b', '⠯': 'p', '⠎': 's', '⠞': 'd', '⠾': 't', '⠺': 'w', '⠚': 'j',
    '⠉': 'z', '⠭': 'c', '⠟': 'gw', '⠻': 'kw', '⠛': 'ng'
  };

  // 粤语：原表韵母 → LSHK 粤拼（同格多读时全部列出）
  var YUE_FINALS = {
    '⠃': ['aa'], '⠑': ['e'], '⠧': ['ou'], '⠕': ['o'],
    '⠩': ['ai'], '⠬': ['aai'], '⠡': ['au'], '⠌': ['aau'],
    '⠓': ['ei'], '⠣': ['oi'], '⠚': ['eoi'], '⠫': ['an'],
    '⠘': ['aan'], '⠝': ['on'], '⠎': ['eon'], '⠛': ['ang', 'ng'],
    '⠉': ['aang'], '⠴': ['ing'], '⠶': ['eng'], '⠰': ['ong'],
    '⠦': ['ung'], '⠒': ['oeng'], '⠱': ['oe'], '⠸': ['am'],
    '⠜': ['aam'], '⠊': ['i'], '⠽': ['iu'], '⠹': ['yu'],
    '⠲': ['in'], '⠆': ['yun'], '⠖': ['im'], '⠥': ['u'],
    '⠳': ['ui'], '⠮': ['un'], '⠨': ['ak'], '⠅': ['aak'],
    '⠗': ['ik'], '⠺': ['ek'], '⠻': ['ok'], '⠟': ['uk'],
    '⠪': ['oek'], '⠔': ['at'], '⠞': ['aat'], '⠋': ['ot'],
    '⠭': ['eot'], '⠢': ['ap'], '⠏': ['aap'], '⠾': ['it'],
    '⠷': ['yut'], '⠯': ['ip'], '⠵': ['ut'], '⠍': ['m']
  };

  // 单点格为声调：第 2/3/4/5/6/8 声；⠄ 在入声韵尾时为第 9 声
  var YUE_TONES = { '⠁': '2', '⠈': '3', '⠄': '4', '⠠': '5', '⠂': '6', '⠐': '8' };

  var LATIN = {
    '⠁': 'a', '⠃': 'b', '⠉': 'c', '⠙': 'd', '⠑': 'e',
    '⠋': 'f', '⠛': 'g', '⠓': 'h', '⠊': 'i', '⠚': 'j',
    '⠅': 'k', '⠇': 'l', '⠍': 'm', '⠝': 'n', '⠕': 'o',
    '⠏': 'p', '⠟': 'q', '⠗': 'r', '⠎': 's', '⠞': 't',
    '⠥': 'u', '⠧': 'v', '⠭': 'x', '⠽': 'y', '⠵': 'z'
  };

  // Greek (International)（el-international）：全局码表，供汉语盲文 ⠨ 及后续语种复用
  var GREEK = {
    code: 'el-international',
    name: '国际希腊字母',
    note: 'Greek (International) → 希腊字母',
    cells: {
      '⠁': 'α', '⠃': 'β', '⠛': 'γ', '⠙': 'δ', '⠑': 'ε',
      '⠵': 'ζ', '⠱': 'η', '⠹': 'θ', '⠊': 'ι', '⠅': 'κ',
      '⠇': 'λ', '⠍': 'μ', '⠝': 'ν', '⠭': 'ξ', '⠕': 'ο',
      '⠏': 'π', '⠗': 'ρ', '⠎': 'σ', '⠞': 'τ', '⠥': 'υ',
      '⠋': 'φ', '⠯': 'χ', '⠽': 'ψ', '⠺': 'ω'
    }
  };

  function extend(base) {
    var out = {};
    for (var k in base) { out[k] = base[k]; }
    for (var i = 1; i < arguments.length; i++) {
      var extra = arguments[i];
      for (var j in extra) { out[j] = extra[j]; }
    }
    return out;
  }

  var profiles = {
    zh: {
      code: 'zh',
      name: '汉语-国通',
      note: '现行盲文 → 注音符号',
      syllable: {
        initials: ZH_INITIALS,
        finals: ZH_FINALS,
        tones: ZH_TONES,
        combos: ZH_COMBOS
      },
      cells: {
        '⠈': '、', '⠘': ['“', '”'], '⠤': ['：', '-'], '⠐': '，', '⠰': '；', '⠀': ' '
      },
      sequences: {
        // Mandarin 标点表（WBW 书页 195）
        '⠐⠆': '。', '⠐⠄': '？', '⠰⠂': '！',
        '⠐⠐⠐': '……', '⠠⠤': '—',
        '⠰⠄': '（', '⠠⠆': '）',
        '⠰⠆': ['[', ']'],
        '⠐⠤': '《', '⠤⠂': '》'
      },
      marks: { '⠠': '大写标记', '⠨': '希腊字母标记' },
      labels: extend({
        '⠁': '阴平', '⠂': '阳平', '⠄': '上声', '⠆': '去声',
        '⠢': 'ㄛ/ㄜ', '⠛': 'ㄍ/ㄐ', '⠅': 'ㄎ/ㄑ', '⠓': 'ㄏ/ㄒ',
        '⠠': '大写', '⠨': '希腊', '⠈': '顿号', '⠘': '引号',
        '⠤': '冒号/连字符', '⠐': '逗号', '⠰': '分号', '⠀': '空方'
      }, ZH_INITIALS, ZH_FINALS)
    },

    yue: {
      code: 'yue',
      name: '汉语-粤语',
      note: '香港粤语盲文 → LSHK 粤拼',
      syllable: {
        initials: YUE_INITIALS,
        finals: YUE_FINALS,
        tones: YUE_TONES
      },
      cells: {
        '⠤': ',', '⠘': '、', '⠢': ';', '⠒': ':', '⠿': '。',
        '⠦': ['?', '“'], '⠮': '!', '⠴': '”', '⠶': ['（', '）'],
        '⠣': '《', '⠜': '》'
      },
      sequences: {
        // Cantonese 标点表（WBW 书页 169）
        '⠄⠄⠄': '…', '⠤⠄': '-', '⠤⠤': '—', '⠰⠆': '·',
        '⠠⠦': '‘', '⠴⠄': '’', '⠠⠶': '[', '⠶⠄': ']'
      },
      labels: {
        '⠁': '第2声', '⠂': '第6声', '⠄': '第4/9声', '⠆': '韵母 yn',
        '⠈': '第3声', '⠠': '第5声', '⠐': '第8声', '⠤': '逗号',
        '⠘': '顿号', '⠢': '韵母 ap', '⠒': '韵母 oeng', '⠿': '句号',
        '⠦': '韵母 ung', '⠮': '韵母 un', '⠴': '韵母 ing', '⠀': '空方'
      }
    },

    ja: {
      code: 'ja',
      name: '日语',
      note: '日本盲文 → 片假名',
      standaloneMarks: false,
      cells: extend({
        '⠁': 'ア', '⠃': 'イ', '⠉': 'ウ', '⠙': 'ル', '⠑': 'ラ',
        '⠋': 'エ', '⠛': 'レ', '⠓': 'リ', '⠊': 'オ', '⠚': 'ロ',
        '⠅': 'ナ', '⠇': 'ニ', '⠍': 'ヌ', '⠝': 'ツ', '⠕': 'タ',
        '⠏': 'ネ', '⠟': 'テ', '⠗': 'チ', '⠎': 'ノ', '⠞': 'ト',
        '⠥': 'ハ', '⠧': 'ヒ', '⠭': 'フ', '⠽': 'ム', '⠵': 'マ',
        '⠯': 'ヘ', '⠿': 'メ', '⠷': 'ミ', '⠮': 'ホ', '⠾': 'モ',
        '⠡': 'カ', '⠣': 'キ', '⠩': 'ク', '⠹': 'ス', '⠱': 'サ',
        '⠫': 'ケ', '⠻': 'セ', '⠳': 'シ', '⠪': 'コ', '⠺': 'ソ',
        '⠌': 'ヤ', '⠬': 'ユ', '⠜': 'ヨ',
        '⠄': 'ワ', '⠆': 'ヰ', '⠖': ['ヱ', '！'], '⠔': 'ヲ',
        '⠴': 'ン', '⠂': 'ッ', '⠒': 'ー',
        '⠶': ['（', '）'], '⠤': ['「', '」'],
        '⠰': '、', '⠲': '。', '⠢': '？', '⠀': ' ' }),
      sequences: extend({
        // 浊音
        '⠐⠡': 'ガ', '⠐⠣': 'ギ', '⠐⠩': 'グ', '⠐⠫': 'ゲ', '⠐⠪': 'ゴ',
        '⠐⠱': 'ザ', '⠐⠳': 'ジ', '⠐⠹': 'ズ', '⠐⠻': 'ゼ', '⠐⠺': 'ゾ',
        '⠐⠕': 'ダ', '⠐⠗': 'ヂ', '⠐⠝': 'ヅ', '⠐⠟': 'デ', '⠐⠞': 'ド',
        '⠐⠥': 'バ', '⠐⠧': 'ビ', '⠐⠭': 'ブ', '⠐⠯': 'ベ', '⠐⠮': 'ボ',
        // 半浊音
        '⠠⠥': 'パ', '⠠⠧': 'ピ', '⠠⠭': 'プ', '⠠⠯': 'ペ', '⠠⠮': 'ポ',
        // 拗音（清音）
        '⠈⠡': 'キャ', '⠈⠩': 'キュ', '⠈⠪': 'キョ',
        '⠈⠱': 'シャ', '⠈⠹': 'シュ', '⠈⠺': 'ショ',
        '⠈⠕': 'チャ', '⠈⠝': 'チュ', '⠈⠞': 'チョ',
        '⠈⠅': 'ニャ', '⠈⠍': 'ニュ', '⠈⠎': 'ニョ',
        '⠈⠥': 'ヒャ', '⠈⠭': 'ヒュ', '⠈⠮': 'ヒョ',
        '⠈⠵': 'ミャ', '⠈⠽': 'ミュ', '⠈⠾': 'ミョ',
        '⠈⠑': 'リャ', '⠈⠙': 'リュ', '⠈⠚': 'リョ',
        // 浊拗音
        '⠘⠡': 'ギャ', '⠘⠩': 'ギュ', '⠘⠪': 'ギョ',
        '⠘⠱': 'ジャ', '⠘⠹': 'ジュ', '⠘⠺': 'ジョ',
        '⠘⠕': 'ヂャ', '⠘⠝': 'ヂュ', '⠘⠞': 'ヂョ',
        '⠘⠥': 'ビャ', '⠘⠭': 'ビュ', '⠘⠮': 'ビョ',
        // 半浊拗音
        '⠨⠥': 'ピャ', '⠨⠭': 'ピュ', '⠨⠮': 'ピョ',
        // 特殊拗音与外来语
        '⠈⠳': 'スィ', '⠈⠗': 'ティ', '⠘⠳': 'ズィ', '⠘⠗': 'ディ',
        '⠈⠋': 'イェ', '⠈⠫': 'キェ', '⠈⠻': 'シェ', '⠈⠟': 'チェ',
        '⠈⠏': 'ニェ', '⠈⠯': 'ヒェ', '⠘⠻': 'ジェ',
        '⠨⠝': 'テュ', '⠨⠬': 'フュ', '⠨⠜': 'フョ',
        '⠸⠝': 'デュ', '⠸⠬': 'ヴュ', '⠸⠜': 'ヴョ',
        '⠐⠉': 'ヴ',
        '⠢⠃': 'ウィ', '⠢⠋': 'ウェ', '⠢⠊': 'ウォ',
        '⠢⠡': 'クァ', '⠢⠣': 'クィ', '⠢⠫': 'クェ', '⠢⠪': 'クォ',
        '⠢⠕': 'ツァ', '⠢⠗': 'ツィ', '⠢⠝': 'トゥ', '⠢⠟': 'ツェ', '⠢⠞': 'ツォ',
        '⠢⠥': 'ファ', '⠢⠧': 'フィ', '⠢⠯': 'フェ', '⠢⠮': 'フォ',
        '⠲⠡': 'グァ', '⠲⠣': 'グィ', '⠲⠫': 'グェ', '⠲⠪': 'グォ',
        '⠲⠝': 'ドゥ', '⠲⠥': 'ヴァ', '⠲⠧': 'ヴィ', '⠲⠯': 'ヴェ', '⠲⠮': 'ヴォ',
        // 标点（WBW 书页 191）
        '⠒⠒': '―', '⠤⠤': '〜', '⠂⠂⠂': '…'
      }),
      marks: {
        '⠐': '浊音', '⠠': '半浊音', '⠈': '拗音',
        '⠘': '浊拗音', '⠨': '半浊拗音', '⠸': 'ヴ拗音'
      },
      labels: {
        '⠐': '浊音', '⠠': '半浊音', '⠈': '拗音', '⠘': '浊拗音',
        '⠨': '半浊拗音', '⠸': 'ヴ拗音', '⠀': '空方'
      }
    },

    en: {
      code: 'en',
      name: '英语',
      note: '英语盲文',
      cells: extend(LATIN, {
        '⠺': 'w', '⠂': ',', '⠆': ';', '⠒': ':', '⠲': '.',
        '⠦': ['?', '“'], '⠴': '”', '⠶': ['(', ')'],
        '⠖': '!', '⠄': "'", '⠤': '-', '⠀': ' '
      }),
      sequences: {
        // English 标点表（WBW 书页 175）
        '⠄⠄⠄': '…', '⠤⠤': '–', '⠤⠤⠤⠤': '—',
        '⠸⠌': '/', '⠔⠔': '*', '⠠⠶': '[', '⠶⠄': ']'
      },
      marks: { '⠠': '大写标记', '⠨': '斜体标记' },
      labels: { '⠺': 'w', '⠦': '?/“', '⠴': '”', '⠶': '()', '⠀': '空方' }
    },

    eo: {
      code: 'eo',
      name: '世界语',
      note: '世界语盲文',
      cells: extend(LATIN, {
        '⠩': 'ĉ', '⠻': 'ĝ', '⠳': 'ĥ', '⠮': 'ŝ', '⠺': 'ĵ',
        '⠬': 'ŭ', '⠜': 'ä', '⠪': 'ö', '⠷': 'ü', '⠾': 'w',
        '⠂': ',', '⠆': ';', '⠒': ':', '⠲': '.', '⠢': '?',
        '⠖': '!', '⠦': '“', '⠴': '”', '⠶': ['(', ')'],
        '⠔': '*', '⠌': '/', '⠤': '-', '⠄': "'", '⠀': ' '
      }),
      sequences: {
        // Esperanto 标点表（WBW 书页 177）
        '⠄⠄⠄': '…', '⠠⠤': '—'
      },
      marks: { '⠨': '大写标记（一级）', '⠠': '大写标记（二级）' },
      labels: { '⠪': 'ö', '⠾': 'w', '⠦': '“', '⠴': '”', '⠶': '()', '⠀': '空方' }
    },

    es: {
      code: 'es',
      name: '西班牙语',
      note: '西班牙语盲文',
      cells: extend(LATIN, {
        '⠻': 'ñ', '⠺': 'w', '⠷': 'á', '⠮': 'é', '⠌': 'í',
        '⠬': 'ó', '⠾': 'ú', '⠳': 'ü',
        '⠂': ',', '⠆': ';', '⠒': ':', '⠦': '"', '⠔': '*',
        '⠣': '(', '⠜': ')', '⠄': ['.', "'"], '⠤': '-',
        '⠢': ['¿', '?'], '⠖': ['¡', '!'], '⠀': ' '
      }),
      sequences: {
        // Spanish 标点表（WBW 书页 201）
        '⠄⠄⠄': '…', '⠤⠤': '—', '⠠⠂': '/'
      },
      marks: { '⠨': '大写标记' },
      labels: {
        '⠻': 'ñ', '⠢': '¿/?', '⠖': '¡/!', '⠄': "./'", '⠤': '-', '⠀': '空方'
      }
    },

    fr: {
      code: 'fr',
      name: '法语',
      note: '法语盲文',
      cells: extend(LATIN, {
        '⠺': 'w', '⠡': 'â', '⠣': 'ê', '⠩': 'î', '⠹': 'ô', '⠱': 'û',
        '⠫': 'ë', '⠻': 'ï', '⠳': 'ü', '⠪': 'œ', '⠯': 'ç',
        '⠿': 'é', '⠷': 'à', '⠮': 'è', '⠾': 'ù',
        '⠢': '?', '⠖': '!', '⠦': '(', '⠴': ')', '⠄': "'",
        '⠶': ['“', '”'], '⠌': '/',
        '⠂': ',', '⠆': ';', '⠒': ':', '⠲': '.', '⠤': '-', '⠀': ' '
      }),
      sequences: {
        // French 标点表（WBW 书页 180）
        '⠐⠔': '*', '⠘⠦': '[', '⠴⠃': ']'
      },
      marks: { '⠨': '大写标记' },
      labels: { '⠿': 'é', '⠯': 'ç', '⠲': '.', '⠌': '/', '⠶': '“/”', '⠀': '空方' }
    },

    ru: {
      code: 'ru',
      name: '俄语',
      note: '俄语盲文',
      cells: {
        '⠁': 'а', '⠃': 'б', '⠉': 'ц', '⠙': 'д', '⠑': 'е',
        '⠋': 'ф', '⠛': 'г', '⠓': 'х', '⠊': 'и', '⠚': 'ж',
        '⠅': 'к', '⠇': 'л', '⠍': 'м', '⠝': 'н', '⠕': 'о',
        '⠏': 'п', '⠟': 'ч', '⠗': 'р', '⠎': 'с', '⠞': 'т',
        '⠥': 'у', '⠭': 'щ', '⠵': 'з', '⠯': 'й', '⠷': 'ъ',
        '⠮': 'ы', '⠾': 'ь', '⠡': 'ё', '⠱': 'ш', '⠫': 'я',
        '⠳': 'ю', '⠪': 'э', '⠺': 'в',
        '⠂': ',', '⠆': ';', '⠒': ':', '⠲': '.', '⠢': '?',
        '⠖': '!', '⠦': '«', '⠴': '»', '⠤': '-', '⠀': ' '
      },
      sequences: {
        // Russian 标点表（WBW 书页 200）
        '⠲⠲⠲': '…', '⠤⠤': '—',
        '⠠⠦': '„', '⠴⠄': '“', '⠠⠶': '[', '⠶⠄': ']'
      },
      marks: { '⠨': '大写标记', '⠸': '斜体标记' },
      labels: { '⠀': '空方' }
    }
  };

  /* ---------------- 朗读读音表 ----------------
   * punct：标点字符 → 各语种读音词（TTS 直接读标点常静音或读错）
   * zh   ：注音符号（去声调）→ 代表汉字（直接查表，不经拼音）
   * yue  ：LSHK 粤拼（去声调数字） → 代表汉字
   * 表以「键:值」空格分隔的紧凑写法维护，加载时解析为对象。
   */
  function sayTable(text) {
    var out = {};
    text.split(/\s+/).forEach(function (item) {
      var i = item.indexOf(':');
      if (i > 0) out[item.slice(0, i)] = item.slice(i + 1);
    });
    return out;
  }

  var PUNCT = {
    ',': { zh: '逗号', yue: '逗號', en: 'comma', ja: 'コンマ', fr: 'virgule', es: 'coma', eo: 'komo', ru: 'запятая' },
    '，': { zh: '逗号', yue: '逗號', en: 'comma', ja: 'コンマ', fr: 'virgule', es: 'coma', eo: 'komo', ru: 'запятая' },
    '、': { zh: '顿号', yue: '頓號', en: 'comma', ja: '読点', fr: 'virgule', es: 'coma', eo: 'komo', ru: 'запятая' },
    ';': { zh: '分号', yue: '分號', en: 'semicolon', ja: 'セミコロン', fr: 'point-virgule', es: 'punto y coma', eo: 'punktokomo', ru: 'точка с запятой' },
    '；': { zh: '分号', yue: '分號', en: 'semicolon', ja: 'セミコロン', fr: 'point-virgule', es: 'punto y coma', eo: 'punktokomo', ru: 'точка с запятой' },
    ':': { zh: '冒号', yue: '冒號', en: 'colon', ja: 'コロン', fr: 'deux-points', es: 'dos puntos', eo: 'dupunkto', ru: 'двоеточие' },
    '：': { zh: '冒号', yue: '冒號', en: 'colon', ja: 'コロン', fr: 'deux-points', es: 'dos puntos', eo: 'dupunkto', ru: 'двоеточие' },
    '.': { zh: '句号', yue: '句號', en: 'period', ja: 'ピリオド', fr: 'point', es: 'punto', eo: 'punkto', ru: 'точка' },
    '。': { zh: '句号', yue: '句號', en: 'period', ja: '句点', fr: 'point', es: 'punto', eo: 'punkto', ru: 'точка' },
    '?': { zh: '问号', yue: '問號', en: 'question mark', ja: '疑問符', fr: "point d'interrogation", es: 'signo de interrogación', eo: 'demandosigno', ru: 'вопросительный знак' },
    '？': { zh: '问号', yue: '問號', en: 'question mark', ja: '疑問符', fr: "point d'interrogation", es: 'signo de interrogación', eo: 'demandosigno', ru: 'вопросительный знак' },
    '¿': { zh: '问号', yue: '問號', en: 'question mark', ja: '疑問符', fr: "point d'interrogation", es: 'signo de interrogación', eo: 'demandosigno', ru: 'вопросительный знак' },
    '!': { zh: '感叹号', yue: '感嘆號', en: 'exclamation mark', ja: '感嘆符', fr: "point d'exclamation", es: 'signo de exclamación', eo: 'krisigno', ru: 'восклицательный знак' },
    '！': { zh: '感叹号', yue: '感嘆號', en: 'exclamation mark', ja: '感嘆符', fr: "point d'exclamation", es: 'signo de exclamación', eo: 'krisigno', ru: 'восклицательный знак' },
    '¡': { zh: '感叹号', yue: '感嘆號', en: 'exclamation mark', ja: '感嘆符', fr: "point d'exclamation", es: 'signo de exclamación', eo: 'krisigno', ru: 'восклицательный знак' },
    '"': { zh: '双引号', yue: '引號', en: 'quotation mark', ja: '引用符', fr: 'guillemet', es: 'comillas', eo: 'citilo', ru: 'кавычки' },
    '“': { zh: '左引号', yue: '左引號', en: 'left quotation mark', ja: '左引用符', fr: 'guillemet ouvrant', es: 'comillas de apertura', eo: 'malferma citilo', ru: 'открывающая кавычка' },
    '”': { zh: '右引号', yue: '右引號', en: 'right quotation mark', ja: '右引用符', fr: 'guillemet fermant', es: 'comillas de cierre', eo: 'ferma citilo', ru: 'закрывающая кавычка' },
    '«': { zh: '左书名号', yue: '左書名號', en: 'left quotation mark', ja: '左二重山形括弧', fr: 'guillemet ouvrant', es: 'comillas angulares', eo: 'malferma citilo', ru: 'открывающая кавычка' },
    '»': { zh: '右书名号', yue: '右書名號', en: 'right quotation mark', ja: '右二重山形括弧', fr: 'guillemet fermant', es: 'comillas angulares', eo: 'ferma citilo', ru: 'закрывающая кавычка' },
    "'": { zh: '单引号', yue: '單引號', en: 'apostrophe', ja: 'アポストロフィ', fr: 'apostrophe', es: 'apóstrofo', eo: 'apostrofo', ru: 'апостроф' },
    '(': { zh: '左括号', yue: '左括號', en: 'left parenthesis', ja: '左括弧', fr: 'parenthèse ouvrante', es: 'paréntesis de apertura', eo: 'malferma krampo', ru: 'открывающая скобка' },
    '（': { zh: '左括号', yue: '左括號', en: 'left parenthesis', ja: '左括弧', fr: 'parenthèse ouvrante', es: 'paréntesis de apertura', eo: 'malferma krampo', ru: 'открывающая скобка' },
    ')': { zh: '右括号', yue: '右括號', en: 'right parenthesis', ja: '右括弧', fr: 'parenthèse fermante', es: 'paréntesis de cierre', eo: 'ferma krampo', ru: 'закрывающая скобка' },
    '）': { zh: '右括号', yue: '右括號', en: 'right parenthesis', ja: '右括弧', fr: 'parenthèse fermante', es: 'paréntesis de cierre', eo: 'ferma krampo', ru: 'закрывающая скобка' },
    '-': { zh: '横线', yue: '橫線', en: 'dash', ja: 'ハイフン', fr: 'tiret', es: 'guion', eo: 'streko', ru: 'дефис' },
    '—': { zh: '破折号', yue: '破折號', en: 'dash', ja: 'ダッシュ', fr: 'tiret', es: 'raya', eo: 'streko', ru: 'тире' },
    '…': { zh: '省略号', yue: '省略號', en: 'ellipsis', ja: '省略記号', fr: 'points de suspension', es: 'puntos suspensivos', eo: 'tripunkto', ru: 'многоточие' },
    '·': { zh: '间隔号', yue: '間隔號', en: 'middle dot', ja: '中黒', fr: 'point médian', es: 'punto medio', eo: 'meza punkto', ru: 'точка посередине' },
    '*': { zh: '星号', yue: '星號', en: 'asterisk', ja: 'アスタリスク', fr: 'astérisque', es: 'asterisco', eo: 'asterisko', ru: 'звёздочка' },
    '/': { zh: '斜杠', yue: '斜槓', en: 'slash', ja: 'スラッシュ', fr: 'barre oblique', es: 'barra', eo: 'oblikva streko', ru: 'косая черта' },
    '–': { zh: '连接号', yue: '連接號', en: 'short dash', ja: 'ダッシュ', fr: 'tiret demi-cadratin', es: 'guion medio', eo: 'streketo', ru: 'среднее тире' },
    '《': { zh: '左书名号', yue: '左書名號', en: 'left angle bracket', ja: '二重山括弧開き', fr: 'guillemet français ouvrant', es: 'comilla angular de apertura', eo: 'malferma franca citilo', ru: 'открывающая угловая кавычка' },
    '》': { zh: '右书名号', yue: '右書名號', en: 'right angle bracket', ja: '二重山括弧閉じ', fr: 'guillemet français fermant', es: 'comilla angular de cierre', eo: 'ferma franca citilo', ru: 'закрывающая угловая кавычка' },
    '[': { zh: '左方括号', yue: '左方括號', en: 'left bracket', ja: '左角括弧', fr: 'crochet ouvrant', es: 'corchete de apertura', eo: 'malferma kvadrata krampo', ru: 'открывающая квадратная скобка' },
    ']': { zh: '右方括号', yue: '右方括號', en: 'right bracket', ja: '右角括弧', fr: 'crochet fermant', es: 'corchete de cierre', eo: 'ferma kvadrata krampo', ru: 'закрывающая квадратная скобка' },
    '„': { zh: '左低引号', yue: '左低引號', en: 'low left quotation mark', ja: '低い左引用符', fr: 'guillemet allemand ouvrant', es: 'comilla alemana de apertura', eo: 'germana malferma citilo', ru: 'открывающая нижняя кавычка' },
    '‘': { zh: '左单引号', yue: '左單引號', en: 'left single quotation mark', ja: '左一重引用符', fr: 'guillemet simple ouvrant', es: 'comilla simple de apertura', eo: 'malferma ununura citilo', ru: 'открывающая одинарная кавычка' },
    '’': { zh: '右单引号', yue: '右單引號', en: 'right single quotation mark', ja: '右一重引用符', fr: 'guillemet simple fermant', es: 'comilla simple de cierre', eo: 'ferma ununura citilo', ru: 'закрывающая одинарная кавычка' },
    '〜': { zh: '波浪号', yue: '波浪號', en: 'wave dash', ja: '波ダッシュ', fr: 'tilde', es: 'virgulilla', eo: 'tildo', ru: 'тильда' },
    '―': { zh: '破折号', yue: '破折號', en: 'bar line', ja: 'ダッシュ線', fr: 'tiret cadratin', es: 'raya', eo: 'streko', ru: 'тире' },
    '،': { zh: '逗号', yue: '逗號', en: 'comma' },
    '؛': { zh: '分号', yue: '分號', en: 'semicolon' },
    '؟': { zh: '问号', yue: '問號', en: 'question mark' },
    '۔': { zh: '句号', yue: '句號', en: 'period' },
    '፣': { en: 'comma' },
    '፤': { en: 'semicolon' },
    '፦': { en: 'colon' },
    '።': { en: 'period' },
    '།': { en: 'period' },
    '।': { zh: '句号', yue: '句號', en: 'period' },
    '「': { en: 'left quotation mark', ja: '左引用符' },
    '」': { en: 'right quotation mark', ja: '右引用符' },
    '&': { en: 'ampersand' },
    '§': { en: 'section sign' },
    '=': { en: 'equals sign' }
  };

  // 注音符号（去声调）→ 代表汉字；键与引擎可产出的注音组合一一对应，单独声母/韵母亦有代表字
  var ZH_SAY = sayTable([
    'ㄅ:玻 ㄅㄚ:八 ㄅㄛ:波 ㄅㄧ:逼 ㄅㄨ:不 ㄅㄞ:掰 ㄅㄠ:包 ㄅㄟ:杯',
    'ㄅㄧㄠ:标 ㄅㄧㄝ:憋 ㄅㄢ:搬 ㄅㄤ:邦 ㄅㄣ:奔 ㄅㄥ:崩 ㄅㄧㄢ:边 ㄅㄧㄣ:宾',
    'ㄅㄧㄥ:冰',
    'ㄆ:坡 ㄆㄚ:趴 ㄆㄛ:坡 ㄆㄧ:批 ㄆㄨ:扑 ㄆㄞ:拍 ㄆㄠ:抛 ㄆㄟ:胚',
    'ㄆㄡ:剖 ㄆㄧㄠ:飘 ㄆㄧㄝ:撇 ㄆㄢ:攀 ㄆㄤ:乓 ㄆㄣ:喷 ㄆㄥ:砰 ㄆㄧㄢ:偏',
    'ㄆㄧㄣ:拼 ㄆㄧㄥ:平',
    'ㄇ:摸 ㄇㄚ:妈 ㄇㄛ:摸 ㄇㄧ:眯 ㄇㄨ:木 ㄇㄞ:买 ㄇㄠ:猫 ㄇㄟ:眉',
    'ㄇㄡ:谋 ㄇㄧㄠ:苗 ㄇㄧㄝ:咩 ㄇㄧㄡ:谬 ㄇㄢ:满 ㄇㄤ:忙 ㄇㄣ:门 ㄇㄥ:蒙',
    'ㄇㄧㄢ:棉 ㄇㄧㄣ:民 ㄇㄧㄥ:明',
    'ㄈ:佛 ㄈㄚ:发 ㄈㄛ:佛 ㄈㄨ:夫 ㄈㄟ:飞 ㄈㄡ:否 ㄈㄢ:翻 ㄈㄤ:方',
    'ㄈㄣ:分 ㄈㄥ:风',
    'ㄉ:得 ㄉㄚ:搭 ㄉㄜ:得 ㄉㄧ:低 ㄉㄨ:都 ㄉㄞ:呆 ㄉㄠ:刀 ㄉㄟ:得',
    'ㄉㄡ:兜 ㄉㄧㄠ:雕 ㄉㄧㄝ:爹 ㄉㄧㄡ:丢 ㄉㄨㄟ:堆 ㄉㄨㄛ:多 ㄉㄢ:单 ㄉㄤ:当',
    'ㄉㄥ:灯 ㄉㄧㄢ:颠 ㄉㄧㄥ:丁 ㄉㄨㄢ:端 ㄉㄨㄣ:蹲 ㄉㄨㄥ:东',
    'ㄊ:特 ㄊㄚ:他 ㄊㄜ:特 ㄊㄧ:梯 ㄊㄨ:秃 ㄊㄞ:胎 ㄊㄠ:掏 ㄊㄡ:偷',
    'ㄊㄧㄠ:挑 ㄊㄧㄝ:贴 ㄊㄨㄟ:推 ㄊㄨㄛ:托 ㄊㄢ:摊 ㄊㄤ:汤 ㄊㄥ:疼 ㄊㄧㄢ:天',
    'ㄊㄧㄥ:听 ㄊㄨㄢ:团 ㄊㄨㄣ:吞 ㄊㄨㄥ:通',
    'ㄋ:讷 ㄋㄚ:拿 ㄋㄜ:呢 ㄋㄧ:泥 ㄋㄨ:奴 ㄋㄩ:女 ㄋㄞ:奶 ㄋㄠ:挠',
    'ㄋㄟ:内 ㄋㄧㄠ:鸟 ㄋㄧㄝ:捏 ㄋㄧㄡ:牛 ㄋㄨㄛ:挪 ㄋㄩㄝ:虐 ㄋㄢ:南 ㄋㄤ:囊',
    'ㄋㄣ:嫩 ㄋㄥ:能 ㄋㄧㄢ:年 ㄋㄧㄤ:娘 ㄋㄧㄣ:您 ㄋㄧㄥ:宁 ㄋㄨㄢ:暖 ㄋㄨㄥ:农',
    'ㄌ:勒 ㄌㄚ:拉 ㄌㄜ:勒 ㄌㄧ:里 ㄌㄨ:卢 ㄌㄩ:驴 ㄌㄞ:来 ㄌㄠ:捞',
    'ㄌㄟ:雷 ㄌㄡ:楼 ㄌㄧㄚ:俩 ㄌㄧㄠ:撩 ㄌㄧㄝ:咧 ㄌㄧㄡ:溜 ㄌㄨㄛ:罗 ㄌㄩㄝ:略',
    'ㄌㄢ:蓝 ㄌㄤ:狼 ㄌㄥ:冷 ㄌㄧㄢ:连 ㄌㄧㄤ:良 ㄌㄧㄣ:林 ㄌㄧㄥ:铃 ㄌㄨㄢ:峦',
    'ㄌㄨㄣ:抡 ㄌㄨㄥ:龙',
    'ㄍ:哥 ㄍㄚ:嘎 ㄍㄜ:哥 ㄐㄧ:鸡 ㄍㄨ:姑 ㄐㄩ:居 ㄍㄞ:该 ㄍㄠ:高',
    'ㄍㄟ:给 ㄍㄡ:沟 ㄐㄧㄚ:家 ㄐㄧㄠ:交 ㄐㄧㄝ:街 ㄐㄧㄡ:揪 ㄍㄨㄚ:瓜 ㄍㄨㄞ:乖',
    'ㄍㄨㄟ:归 ㄍㄨㄛ:锅 ㄐㄩㄝ:撅 ㄍㄢ:干 ㄍㄤ:钢 ㄍㄣ:根 ㄍㄥ:耕 ㄐㄧㄢ:尖',
    'ㄐㄧㄤ:江 ㄐㄧㄣ:金 ㄐㄧㄥ:京 ㄍㄨㄢ:关 ㄍㄨㄤ:光 ㄍㄨㄣ:滚 ㄍㄨㄥ:工 ㄐㄩㄢ:捐',
    'ㄐㄩㄣ:军 ㄐㄩㄥ:炯',
    'ㄎ:科 ㄎㄚ:咖 ㄎㄜ:科 ㄑㄧ:七 ㄎㄨ:哭 ㄑㄩ:区 ㄎㄞ:开 ㄎㄠ:考',
    'ㄎㄡ:抠 ㄑㄧㄚ:掐 ㄑㄧㄠ:敲 ㄑㄧㄝ:切 ㄑㄧㄡ:秋 ㄎㄨㄚ:夸 ㄎㄨㄞ:快 ㄎㄨㄟ:亏',
    'ㄎㄨㄛ:阔 ㄑㄩㄝ:缺 ㄎㄢ:刊 ㄎㄤ:康 ㄎㄣ:肯 ㄎㄥ:坑 ㄑㄧㄢ:千 ㄑㄧㄤ:枪',
    'ㄑㄧㄣ:亲 ㄑㄧㄥ:青 ㄎㄨㄢ:宽 ㄎㄨㄤ:筐 ㄎㄨㄣ:昆 ㄎㄨㄥ:空 ㄑㄩㄢ:圈 ㄑㄩㄣ:群',
    'ㄑㄩㄥ:穷',
    'ㄏ:喝 ㄏㄚ:哈 ㄏㄜ:喝 ㄒㄧ:西 ㄏㄨ:呼 ㄒㄩ:虚 ㄏㄞ:嗨 ㄏㄠ:蒿',
    'ㄏㄟ:黑 ㄏㄡ:喉 ㄒㄧㄚ:虾 ㄒㄧㄠ:消 ㄒㄧㄝ:些 ㄒㄧㄡ:休 ㄏㄨㄚ:花 ㄏㄨㄞ:怀',
    'ㄏㄨㄟ:灰 ㄏㄨㄛ:豁 ㄒㄩㄝ:靴 ㄏㄢ:憨 ㄏㄤ:航 ㄏㄣ:痕 ㄏㄥ:亨 ㄒㄧㄢ:先',
    'ㄒㄧㄤ:香 ㄒㄧㄣ:新 ㄒㄧㄥ:星 ㄏㄨㄢ:欢 ㄏㄨㄤ:荒 ㄏㄨㄣ:昏 ㄏㄨㄥ:轰 ㄒㄩㄢ:宣',
    'ㄒㄩㄣ:熏 ㄒㄩㄥ:兄',
    'ㄓ:知 ㄓㄚ:扎 ㄓㄜ:遮 ㄓㄧ:知 ㄓㄨ:猪 ㄓㄞ:摘 ㄓㄠ:招 ㄓㄡ:周',
    'ㄓㄨㄚ:抓 ㄓㄨㄞ:拽 ㄓㄨㄟ:追 ㄓㄨㄛ:桌 ㄓㄢ:沾 ㄓㄤ:张 ㄓㄣ:真 ㄓㄥ:争',
    'ㄓㄨㄢ:专 ㄓㄨㄤ:装 ㄓㄨㄣ:准 ㄓㄨㄥ:中',
    'ㄔ:蚩 ㄔㄚ:插 ㄔㄜ:车 ㄔㄧ:吃 ㄔㄨ:出 ㄔㄞ:拆 ㄔㄠ:超 ㄔㄡ:抽',
    'ㄔㄨㄞ:揣 ㄔㄨㄟ:吹 ㄔㄨㄛ:戳 ㄔㄢ:搀 ㄔㄤ:昌 ㄔㄣ:称 ㄔㄥ:撑 ㄔㄨㄢ:穿',
    'ㄔㄨㄤ:窗 ㄔㄨㄣ:春 ㄔㄨㄥ:冲',
    'ㄕ:诗 ㄕㄚ:沙 ㄕㄜ:蛇 ㄕㄧ:诗 ㄕㄨ:书 ㄕㄞ:筛 ㄕㄠ:烧 ㄕㄟ:谁',
    'ㄕㄡ:收 ㄕㄨㄚ:刷 ㄕㄨㄞ:摔 ㄕㄨㄟ:水 ㄕㄨㄛ:说 ㄕㄢ:山 ㄕㄤ:商 ㄕㄣ:深',
    'ㄕㄥ:生 ㄕㄨㄢ:栓 ㄕㄨㄤ:双 ㄕㄨㄣ:顺',
    'ㄖ:日 ㄖㄜ:热 ㄖㄧ:日 ㄖㄨ:如 ㄖㄠ:饶 ㄖㄡ:柔 ㄖㄨㄟ:锐 ㄖㄨㄛ:若',
    'ㄖㄢ:燃 ㄖㄤ:嚷 ㄖㄣ:人 ㄖㄥ:扔 ㄖㄨㄢ:软 ㄖㄨㄣ:润 ㄖㄨㄥ:荣',
    'ㄗ:资 ㄗㄚ:杂 ㄗㄜ:则 ㄗㄧ:资 ㄗㄨ:租 ㄗㄞ:栽 ㄗㄠ:遭 ㄗㄟ:贼',
    'ㄗㄡ:邹 ㄗㄨㄟ:最 ㄗㄨㄛ:作 ㄗㄢ:咱 ㄗㄤ:脏 ㄗㄣ:怎 ㄗㄥ:增 ㄗㄨㄢ:钻',
    'ㄗㄨㄣ:尊 ㄗㄨㄥ:宗',
    'ㄘ:雌 ㄘㄚ:擦 ㄘㄜ:册 ㄘㄧ:词 ㄘㄨ:粗 ㄘㄞ:猜 ㄘㄠ:操 ㄘㄡ:凑',
    'ㄘㄨㄟ:催 ㄘㄨㄛ:搓 ㄘㄢ:参 ㄘㄤ:仓 ㄘㄣ:岑 ㄘㄥ:层 ㄘㄨㄢ:蹿 ㄘㄨㄣ:村',
    'ㄘㄨㄥ:葱',
    'ㄙ:思 ㄙㄚ:撒 ㄙㄜ:色 ㄙㄧ:思 ㄙㄨ:苏 ㄙㄞ:塞 ㄙㄠ:骚 ㄙㄡ:搜',
    'ㄙㄨㄟ:虽 ㄙㄨㄛ:缩 ㄙㄢ:三 ㄙㄤ:桑 ㄙㄣ:森 ㄙㄥ:僧 ㄙㄨㄢ:酸 ㄙㄨㄣ:孙',
    'ㄙㄨㄥ:松',
    'ㄚ:啊 ㄜ:鹅 ㄧ:衣 ㄨ:乌 ㄩ:迂 ㄦ:儿 ㄞ:哀 ㄠ:熬',
    'ㄟ:诶 ㄡ:欧 ㄧㄚ:呀 ㄧㄠ:腰 ㄧㄝ:耶 ㄧㄡ:优 ㄨㄚ:挖 ㄨㄞ:歪',
    'ㄨㄟ:威 ㄨㄛ:窝 ㄩㄝ:约 ㄢ:安 ㄤ:昂 ㄣ:恩 ㄥ:鞥 ㄧㄢ:烟',
    'ㄧㄤ:央 ㄧㄣ:因 ㄧㄥ:英 ㄨㄢ:弯 ㄨㄤ:汪 ㄨㄣ:温 ㄨㄥ:翁 ㄩㄢ:冤',
    'ㄩㄣ:晕 ㄩㄥ:拥'
  ].join(' '));

  // 粤拼（去声调）→ 代表汉字；未收录的音节回退为原粤拼文本
  var YUE_SAY = sayTable([
    'aa:阿 aai:唉 aau:拗 aam:啱 aan:晏 aang:硬 aap:鸭 aat:压 ai:矮 au:欧 am:庵',
    'ang:莺 ap:噏 ak:厄 e:诶 o:哦 oi:爱 ou:奥 on:安 ong:肮 ok:恶 ung:瓮',
    'yu:于 yun:冤 yut:月 m:唔 ng:五',
    'baa:巴 baai:摆 baau:包 baan:班 baat:八 baak:百 bai:闭 bat:笔 bak:北 bei:悲',
    'beng:饼 bik:逼 bin:边 bing:冰 biu:标 bo:波 bong:帮 buk:卜 bun:搬 bung:捧 but:拨',
    'paa:怕 paai:排 paak:拍 paan:攀 paang:棚 paau:抛 pang:朋 pat:匹 pei:皮 peng:平',
    'pik:劈 pin:片 ping:平 pit:撇 po:破 pong:旁 pou:普 pui:陪 pun:盘 pung:碰',
    'maa:妈 maai:埋 maan:慢 maat:抹 mai:米 mak:麦 man:文 mat:物 mau:谋 mei:美',
    'meng:名 miu:秒 min:面 ming:明 mit:灭 mo:摸 mong:望 mou:毛 mui:妹 muk:木',
    'mun:门 mung:梦',
    'faa:花 faai:快 faan:翻 faat:发 fai:费 fan:分 fat:忽 fau:否 fei:飞 fo:火',
    'fong:方 fu:夫 fuk:福 fung:风 fut:阔',
    'daai:带 daam:担 daan:单 daap:答 daat:达 dai:底 dam:耽 dang:灯 dau:兜 dei:地',
    'deng:钉 di:啲 dim:点 din:颠 ding:丁 diu:丢 do:多 doe:朵 doi:代 dou:刀',
    'deoi:对 deon:顿 dung:东 duk:督 dyun:端',
    'taa:他 taai:太 taam:探 taan:摊 tai:睇 tau:头 tiu:跳 tim:甜 tin:天 ting:听',
    'tip:贴 tit:铁 tou:土 toi:台 tong:汤 tung:通 tuk:秃',
    'naa:拿 naai:奶 naam:南 naan:难 naau:闹 nau:扭 nei:你 neoi:女 noi:内 nou:奴',
    'nung:农',
    'laa:啦 laai:拉 laan:兰 lai:黎 lam:林 lang:冷 lap:立 lau:流 lei:李 ling:灵',
    'liu:撩 lo:罗 loeng:两 loi:来 long:浪 lou:老 lung:龙 luk:绿',
    'gaa:家 gaai:街 gaam:监 gaan:间 gaap:甲 gaau:交 gai:鸡 gam:甘 gan:跟 gang:耕',
    'gap:急 gat:吉 gau:九 gei:机 geng:颈 gim:兼 gin:见 ging:经 gip:劫 git:结',
    'gik:击 go:哥 goe:锯 goeng:姜 goi:该 gong:江 gou:高 gu:姑 gun:官 gung:工',
    'gwaa:瓜 gwaai:乖 gwaan:关 gwaang:逛 gwan:军 gwat:骨 gwing:炯 gwok:国 gwong:光',
    'kaa:卡 kaau:靠 kam:琴 kan:勤 kap:及 kau:求 kei:奇 keoi:佢 kiu:桥 kim:钳',
    'kin:乾 king:倾 kit:揭 kong:狂 kwaa:夸 kwai:亏 kwan:昆 kwong:矿',
    'ngaam:岩 ngaan:眼 ngai:危 ngan:银 ngau:牛 ngaang:硬 ngo:我 ngoi:外 ngon:岸 ngou:傲',
    'haa:哈 haai:鞋 haam:咸 haan:闲 haau:考 hai:系 ham:含 haang:行 hap:合 hau:口',
    'hei:希 heoi:去 hoeng:香 hek:吃 hin:牵 hing:轻 hip:协 hiu:晓 ho:何 hoi:开',
    'hong:康 hou:好 hung:空 huk:哭',
    'waa:蛙 waai:歪 waan:弯 waang:横 wai:威 wan:温 wat:屈 wei:喂 wing:永 wo:窝',
    'wong:王 wu:乌 wui:会 wun:碗 wut:活',
    'zaa:渣 zaap:集 zaau:找 zai:仔 zan:真 zang:争 zap:汁 zat:质 zau:走 ze:姐',
    'zeoi:嘴 zeon:准 zi:知 zik:即 zim:尖 zin:煎 zing:精 zip:接 zit:节 ziu:招 zo:左',
    'zoeng:张 zoi:再 zou:早 zuk:竹 zung:钟 zyu:猪 zyun:专 zyut:绝',
    'caai:猜 caan:餐 caat:擦 caau:抄 cai:妻 cam:参 can:亲 cap:辑 cat:七 cau:抽',
    'ce:车 cek:尺 ceng:请 ceoi:吹 ceon:春 ceot:出 ci:雌 cik:斥 cim:签 cin:千',
    'cing:清 ciu:超 co:初 coeng:窗 coi:菜 cong:仓 cou:粗 cuk:束 cung:冲 cyu:处 cyun:穿',
    'saa:沙 saai:晒 saam:三 saan:山 saat:杀 saau:稍 sai:西 sam:心 san:身 sang:生',
    'sap:十 sat:膝 sau:手 sei:死 seon:信 seng:声 seoi:水 si:诗 sik:识 sim:闪 sin:先',
    'sing:星 siu:小 so:梳 soeng:相 song:桑 sou:苏 suk:叔 sung:送 syu:书 syun:孙',
    'jam:音 jan:人 jat:一 jau:有 je:嘢 joek:约 jung:壅 jyu:于 jyun:冤 jyut:月',
    'jim:阉 jin:烟 jing:英 jip:叶 jit:热 jiu:妖 joeng:样'
  ].join(' '));

  // 合并从核对码表提取的其余语种方案（core/data-extra.js）
  if (global.BRAILLE_EXTRA_LANGUAGES) {
    global.BRAILLE_EXTRA_LANGUAGES.forEach(function (p) {
      if (p && p.code && !profiles[p.code]) profiles[p.code] = p;
    });
  }

  // 固定优先顺序：eo/zh/en/fr/es/ru/ar，其余按语种代号排序
  var primaryOrder = ['eo', 'zh', 'en', 'fr', 'es', 'ru', 'ar'];
  var order = [];
  primaryOrder.forEach(function (code) {
    if (profiles[code]) order.push(code);
  });
  Object.keys(profiles).filter(function (code) {
    return primaryOrder.indexOf(code) < 0;
  }).sort().forEach(function (code) {
    order.push(code);
  });

  global.BRAILLE_DATA = {
    order: order,
    digits: DIGITS,
    greek: GREEK,
    numberSign: '⠼',
    space: '⠀',
    profiles: profiles,
    say: { punct: PUNCT, zh: ZH_SAY, yue: YUE_SAY }
  };
})(window);
