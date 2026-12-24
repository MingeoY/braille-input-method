/*
 * 极简 ZIP 工具（无第三方依赖）
 *   写出：仅 store 方式（不压缩），音频原样保存，任何解压工具都能打开
 *   读入：兼容 store 与 deflate（deflate 需浏览器支持 DecompressionStream）
 */
(function (global) {
  'use strict';

  var LOCAL_SIG = 0x04034b50;
  var CENTRAL_SIG = 0x02014b50;
  var EOCD_SIG = 0x06054b50;

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function toBytes(data) {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    return new TextEncoder().encode(String(data));
  }

  function blobToBytes(blob) {
    if (!blob) return Promise.resolve(new Uint8Array(0));
    if (blob.arrayBuffer) {
      return blob.arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
    }
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(new Uint8Array(reader.result)); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsArrayBuffer(blob);
    });
  }

  function nowFields() {
    var d = new Date();
    var year = Math.max(1980, d.getFullYear());
    return {
      time: ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff,
      date: (((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff
    };
  }

  /* files: [{ path: string, data: Uint8Array | ArrayBuffer | string }] */
  function build(files) {
    var encoder = new TextEncoder();
    var stamp = nowFields();
    var parts = [];
    var central = [];
    var offset = 0;

    files.forEach(function (file) {
      var name = encoder.encode(file.path);
      var data = toBytes(file.data);
      var crc = crc32(data);

      var local = new Uint8Array(30 + name.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, LOCAL_SIG, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // 文件名使用 UTF-8
      lv.setUint16(8, 0, true); // store
      lv.setUint16(10, stamp.time, true);
      lv.setUint16(12, stamp.date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      local.set(name, 30);
      parts.push(local, data);

      var cen = new Uint8Array(46 + name.length);
      var cv = new DataView(cen.buffer);
      cv.setUint32(0, CENTRAL_SIG, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, stamp.time, true);
      cv.setUint16(14, stamp.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cen.set(name, 46);
      central.push(cen);

      offset += local.length + data.length;
    });

    var centralSize = 0;
    central.forEach(function (cen) { centralSize += cen.length; });
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, EOCD_SIG, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob(parts.concat(central, [end]), { type: 'application/zip' });
  }

  function inflateRaw(bytes) {
    if (typeof global.DecompressionStream === 'undefined') {
      return Promise.reject(new Error('当前浏览器不支持解压 deflate 压缩的 ZIP，请使用本页导出的文件'));
    }
    var stream = new Blob([bytes]).stream().pipeThrough(new global.DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (buf) {
      return new Uint8Array(buf);
    });
  }

  /* 返回 [{ path, bytes }] */
  function unzip(input) {
    return Promise.resolve().then(function () {
      if (input instanceof ArrayBuffer || input instanceof Uint8Array) return input;
      return blobToBytes(input);
    }).then(function (bytes) {
      if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes);
      var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      var eocd = -1;
      var floor = Math.max(0, bytes.length - 66000);
      for (var i = bytes.length - 22; i >= floor; i--) {
        if (view.getUint32(i, true) === EOCD_SIG) { eocd = i; break; }
      }
      if (eocd < 0) throw new Error('不是有效的 ZIP 文件');

      var count = view.getUint16(eocd + 10, true);
      var pos = view.getUint32(eocd + 16, true);
      var decoder = new TextDecoder('utf-8');
      var out = [];
      var chain = Promise.resolve();

      for (var n = 0; n < count; n++) {
        if (pos + 46 > bytes.length || view.getUint32(pos, true) !== CENTRAL_SIG) break;
        var method = view.getUint16(pos + 10, true);
        var csize = view.getUint32(pos + 20, true);
        var nameLen = view.getUint16(pos + 28, true);
        var extraLen = view.getUint16(pos + 30, true);
        var commentLen = view.getUint16(pos + 32, true);
        var localOffset = view.getUint32(pos + 42, true);
        var name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
        var localNameLen = view.getUint16(localOffset + 26, true);
        var localExtraLen = view.getUint16(localOffset + 28, true);
        var dataStart = localOffset + 30 + localNameLen + localExtraLen;
        var raw = bytes.subarray(dataStart, dataStart + csize);
        pos += 46 + nameLen + extraLen + commentLen;

        (function (path, payload, code) {
          if (code === 0) {
            out.push({ path: path, bytes: payload });
          } else if (code === 8) {
            chain = chain.then(function () {
              return inflateRaw(payload).then(function (data) {
                out.push({ path: path, bytes: data });
              });
            });
          }
        })(name, raw, method);
      }

      return chain.then(function () { return out; });
    });
  }

  global.BrailleZip = { build: build, unzip: unzip, blobToBytes: blobToBytes };
})(window);
