/**
 * theme-init.js
 * Script clásico y muy pequeño que se ejecuta en el <head> antes de pintar,
 * para aplicar el tema guardado y evitar el "parpadeo" de colores.
 * La lógica completa del selector vive en js/modules/theme.js.
 */
(function applySavedTheme() {
  var theme = 'light';
  try {
    // theme.js guarda el valor como JSON (por ejemplo "\"dark\"").
    var saved = JSON.parse(window.localStorage.getItem('driblakicks:theme'));
    if (saved === 'light' || saved === 'dark') {
      theme = saved;
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark';
    }
  } catch (error) {
    // Si el almacenamiento está bloqueado se usa el tema claro.
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
