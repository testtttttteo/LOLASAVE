import { defineConfig } from 'vite';

// Configuración de Vite para LOLA.
// El juego vive entero en index.html con scripts y estilos en línea: el build debe
// dejarlo tal cual y solo empaquetar los módulos de src/. manifest.webmanifest,
// icon.svg y .nojekyll están en public/ y se copian sin cambios a la raíz de dist/.
export default defineConfig({
  // Rutas relativas: el juego funciona en la raíz del dominio o en una subcarpeta.
  base: './',
  build: {
    // Obligatorio: con el valor por defecto Vite minifica y reescribe el bloque
    // <style> en línea de index.html (comprobado). Así el CSS queda idéntico.
    cssMinify: false,
    // El index.html pesa ~2,3 MB; no vale la pena calcular el tamaño comprimido en cada build.
    reportCompressedSize: false,
  },
});
