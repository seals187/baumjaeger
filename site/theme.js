// Hell / Dunkel: läuft synchron im <head>, damit beim Laden nichts hell aufblitzt.
// Wahl: 'auto' (Gerät), 'light' oder 'dark' – gemerkt in localStorage.
(function () {
  var KEY = 'baumjaeger.theme';
  var media = window.matchMedia('(prefers-color-scheme: dark)');
  function pref() { try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; } }
  function apply() {
    var p = pref(), dark = p === 'dark' || (p === 'auto' && media.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#111613' : '#1F5C3D';
    document.dispatchEvent(new CustomEvent('bj:theme', { detail: p }));
  }
  window.bjTheme = {
    get: pref,
    set: function (v) { try { localStorage.setItem(KEY, v); } catch (e) { /* privater Modus */ } apply(); },
  };
  if (media.addEventListener) media.addEventListener('change', apply);
  apply();
})();
