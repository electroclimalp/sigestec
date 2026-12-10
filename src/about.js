// Cambio 146 (v0.6.29): sección «Acerca de». Texto aprobado por Juan: no cambiarlo sin que lo pida.
import { safe } from './app-context.js';

export const ABOUT_CONTACT = {
  email: 'electroclimalaplata@gmail.com',
  instagram: 'electroclimalp',
  instagramUrl: 'https://www.instagram.com/electroclimalp/'
};

export function appVersion() {
  return document.querySelector('meta[name="application-version"]')?.content || '';
}

export function renderAbout(root, onBack) {
  const mail = `mailto:${ABOUT_CONTACT.email}?subject=${encodeURIComponent('SIGESTEC')}`;
  root.innerHTML = `<div class="page-heading"><div><p class="eyebrow">SIGESTEC</p><h1>Acerca de SIGESTEC</h1></div><button class="secondary" id="back-home">← Volver</button></div>
  <article class="panel about-panel">
    <header class="about-author">
      <img class="about-photo" src="icons/juan-pablo-roig.webp?v=146" alt="Juan Pablo Roig" width="96" height="96" loading="lazy" decoding="async">
      <div><strong>Juan Pablo Roig</strong><span>Electroclima · Lago Puelo, Chubut</span></div>
    </header>
    <div class="about-text">
      <p>SIGESTEC empezó como una planilla de Excel. La idea era simple: dejar de hacer a mano los cálculos de DPMS de cada instalación. Pero una fórmula llevó a otra y apareció la pregunta de siempre: «¿y si además…?». Así, casi sin darme cuenta, aquella planilla terminó siendo esto.</p>
      <p>Soy Juan Pablo Roig, de Electroclima. Soy técnico electricista, electrónico y en aire acondicionado. Vivo y trabajo en Lago Puelo, Chubut. Me dedico a la actividad técnica y también doy cursos de electricidad y climatización. Todo lo que tiene la app sale de ahí: de lo que necesito en una instalación, de lo que me preguntan los alumnos y de lo que me hubiera gustado tener cuando arranqué.</p>
      <p>Los cálculos se apoyan en la normativa vigente, como la AEA, en los manuales de los fabricantes y en fundamentos técnicos, con sus fuentes a la vista. Las referencias prácticas de campo están señaladas como tales. Aun así, ninguna herramienta reemplaza el criterio del técnico.</p>
      <p>Es una herramienta hecha por alguien del oficio para la gente del oficio. Un proyecto independiente, libre y gratuito, que sigue creciendo con la experiencia y los aportes de quienes lo utilizan.</p>
      <p>Si algo no anda o se te ocurre una mejora, <a href="${safe(mail)}">escribime</a>.</p>
    </div>
    <footer class="about-meta">
      <span>SIGESTEC v${safe(appVersion())}</span>
      <span>Contacto: <a href="${safe(mail)}">${safe(ABOUT_CONTACT.email)}</a></span>
      <span>Instagram: <a href="${safe(ABOUT_CONTACT.instagramUrl)}" target="_blank" rel="noopener">@${safe(ABOUT_CONTACT.instagram)}</a></span>
      <span><a href="privacidad.html" target="_blank" rel="noopener">Política de privacidad</a></span>
    </footer>
  </article>`;
  root.querySelector('#back-home').onclick = () => onBack?.();
  window.scrollTo?.(0, 0);
}
