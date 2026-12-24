/*
 * 本地录制音色仓库（IndexedDB）
 *   一条记录 = 某语种某个可上屏文本的一段录音
 *   键：lang + U+0001 + text；无 IndexedDB 时退化为内存存储，页面仍可用但不持久
 *   导出：ZIP（manifest.json + clips/0001.webm…）；导入：读取本模块导出的 ZIP
 */
(function (global) {
  'use strict';

  var DB_NAME = 'braille-voice-db';
  var STORE = 'clips';
  var VERSION = 1;
  var memory = {};
  var dbPromise = null;

  function keyOf(lang, text) { return lang + '\u0001' + text; }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) { reject(new Error('no-indexeddb')); return; }
      var req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          var store = db.createObjectStore(STORE, { keyPath: 'key' });
          store.createIndex('lang', 'lang', { unique: false });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('open-failed')); };
      req.onblocked = function () { reject(new Error('open-blocked')); };
    });
    return dbPromise;
  }

  function run(mode, task) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(STORE, mode);
        var request = task(t.objectStore(STORE));
        t.oncomplete = function () { resolve(request ? request.result : undefined); };
        t.onerror = function () { reject(t.error || new Error('tx-failed')); };
        t.onabort = function () { reject(t.error || new Error('tx-aborted')); };
      });
    });
  }

  function memoryList() {
    return Object.keys(memory).map(function (k) { return memory[k]; });
  }

  function put(rec) {
    var record = {
      key: keyOf(rec.lang, rec.text),
      lang: rec.lang,
      text: rec.text,
      cells: rec.cells || '',
      mime: rec.mime || 'audio/webm',
      dur: rec.dur || 0,
      at: rec.at || Date.now(),
      blob: rec.blob
    };
    return run('readwrite', function (store) { store.put(record); }).then(function () {
      return record;
    }, function () {
      memory[record.key] = record;
      return record;
    });
  }

  function get(lang, text) {
    var key = keyOf(lang, text);
    return run('readonly', function (store) { return store.get(key); }).then(function (rec) {
      return rec || null;
    }, function () {
      return memory[key] || null;
    });
  }

  /* 按语种顺序查找第一条本地录音 */
  function getForLangs(langs, text) {
    var order = (langs || []).slice();
    return new Promise(function (resolve) {
      var i = 0;
      (function next() {
        if (i >= order.length) { resolve(null); return; }
        var lang = order[i++];
        get(lang, text).then(function (rec) {
          if (rec && rec.blob) resolve({ lang: lang, blob: rec.blob, mime: rec.mime, dur: rec.dur });
          else next();
        });
      })();
    });
  }

  function del(lang, text) {
    var key = keyOf(lang, text);
    return run('readwrite', function (store) { store.delete(key); }).then(function () {
      delete memory[key];
    }, function () {
      delete memory[key];
    });
  }

  function listAll() {
    return run('readonly', function (store) { return store.getAll(); }).then(function (list) {
      return list || [];
    }, function () {
      return memoryList();
    });
  }

  function listLang(lang) {
    return run('readonly', function (store) {
      return store.index('lang').getAll(IDBKeyRange.only(lang));
    }).then(function (list) {
      return list || [];
    }, function () {
      return memoryList().filter(function (r) { return r.lang === lang; });
    });
  }

  function summary() {
    return listAll().then(function (list) {
      var byLang = {};
      list.forEach(function (r) {
        byLang[r.lang] = (byLang[r.lang] || 0) + 1;
      });
      return { total: list.length, byLang: byLang };
    });
  }

  function extOf(mime) {
    var m = String(mime || '').toLowerCase();
    if (m.indexOf('webm') >= 0) return 'webm';
    if (m.indexOf('ogg') >= 0) return 'ogg';
    if (m.indexOf('mp4') >= 0 || m.indexOf('aac') >= 0) return 'm4a';
    if (m.indexOf('mpeg') >= 0) return 'mp3';
    if (m.indexOf('wav') >= 0) return 'wav';
    return 'bin';
  }

  function pad(num, size) {
    var s = String(num);
    while (s.length < size) s = '0' + s;
    return s;
  }

  /* langs 为空表示导出全部语种 */
  function exportZip(langs) {
    return listAll().then(function (list) {
      var wanted = list.filter(function (r) {
        return r.blob && (!langs || langs.indexOf(r.lang) >= 0);
      });
      wanted.sort(function (a, b) {
        if (a.lang !== b.lang) return a.lang < b.lang ? -1 : 1;
        return a.text < b.text ? -1 : (a.text > b.text ? 1 : 0);
      });
      var manifest = {
        app: 'braille-input-method',
        type: 'voice-clips',
        version: 1,
        exportedAt: new Date().toISOString(),
        clips: []
      };
      var files = [];
      var chain = Promise.resolve();
      wanted.forEach(function (rec, index) {
        chain = chain.then(function () {
          var path = 'clips/' + pad(index + 1, 4) + '.' + extOf(rec.mime);
          return global.BrailleZip.blobToBytes(rec.blob).then(function (bytes) {
            files.push({ path: path, data: bytes });
            manifest.clips.push({
              lang: rec.lang,
              text: rec.text,
              cells: rec.cells || '',
              mime: rec.mime || 'audio/webm',
              dur: rec.dur || 0,
              at: rec.at || 0,
              file: path
            });
          });
        });
      });
      return chain.then(function () {
        files.unshift({
          path: 'manifest.json',
          data: new TextEncoder().encode(JSON.stringify(manifest, null, 2))
        });
        return { blob: global.BrailleZip.build(files), count: manifest.clips.length };
      });
    });
  }

  function importZip(file) {
    return global.BrailleZip.unzip(file).then(function (entries) {
      var files = {};
      entries.forEach(function (entry) { files[entry.path] = entry.bytes; });
      var raw = files['manifest.json'];
      if (!raw) throw new Error('压缩包内缺少 manifest.json');
      var manifest = JSON.parse(new TextDecoder('utf-8').decode(raw));
      var clips = manifest.clips || [];
      var added = 0;
      var missing = 0;
      var langs = {};
      var chain = Promise.resolve();
      clips.forEach(function (clip) {
        chain = chain.then(function () {
          var bytes = files[clip.file];
          if (!bytes || !clip.text || !clip.lang) { missing++; return; }
          var blob = new Blob([bytes], { type: clip.mime || 'audio/webm' });
          return put({
            lang: clip.lang,
            text: clip.text,
            cells: clip.cells,
            mime: clip.mime,
            dur: clip.dur,
            at: clip.at,
            blob: blob
          }).then(function () {
            added++;
            langs[clip.lang] = true;
          });
        });
      });
      return chain.then(function () {
        return { total: clips.length, added: added, missing: missing, langs: Object.keys(langs) };
      });
    });
  }

  global.BrailleVoiceStore = {
    put: put,
    get: get,
    getForLangs: getForLangs,
    'delete': del,
    listAll: listAll,
    listLang: listLang,
    summary: summary,
    exportZip: exportZip,
    importZip: importZip
  };
})(window);
