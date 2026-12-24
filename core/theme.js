/* 主题：浅色 / 深色 / 跟随系统（需在 <head> 中同步加载，首屏即应用已保存主题） */
(function (global) {
  'use strict';

  var KEY = 'braille-theme';

  function read() {
    try {
      var value = localStorage.getItem(KEY);
      if (value === 'light' || value === 'dark' || value === 'system') return value;
    } catch (e) {}
    return 'system';
  }

  function paint(theme) {
    var root = document.documentElement;
    if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
    else root.removeAttribute('data-theme');
    var buttons = document.querySelectorAll('.theme-btn');
    Array.prototype.forEach.call(buttons, function (btn) {
      var on = btn.dataset.theme === theme;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function set(theme) {
    try { localStorage.setItem(KEY, theme); } catch (e) {}
    paint(theme);
  }

  function bind(container) {
    var root = container || document;
    Array.prototype.forEach.call(root.querySelectorAll('.theme-btn'), function (btn) {
      btn.addEventListener('click', function () { set(btn.dataset.theme); });
    });
    paint(read());
  }

  paint(read());
  global.BrailleTheme = { current: read, set: set, bind: bind };
})(window);
