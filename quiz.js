// Lógica del menú hamburguesa + sección de Preguntas (3 rondas, con nombre,
// paso de resultado, y sección secreta de respuestas). Está separado de
// app.js a propósito: no toca nada de la lógica de cámara/AR.

(function () {
  const QUESTIONS = [
    {
      key: 'color',
      legend: '¿Qué color te representa?',
      options: ['Azul', 'Verde', 'Rojo', 'Negro'],
    },
    {
      key: 'lugar',
      legend: '¿Dónde te sentís más vos?',
      options: ['En la naturaleza', 'En la ciudad', 'En el mar', 'En el desierto', 'En un bosque'],
    },
    {
      key: 'musica',
      legend: '¿Qué género musical usarías para describirte?',
      options: ['Rock', 'Reggaeton / Urbano', 'Electrónica', 'Indie / Alternativo'],
    },
  ];

  const TOTAL_ROUNDS = 3;

  /* ------------------------------------------------------------------------
     Envío de mail por Formspree cada vez que un usuario termina una ronda
     (sus 3 preguntas + nombre). No hay backend propio, así que usamos
     Formspree: un servicio gratuito que recibe un POST desde el navegador
     y te reenvía el contenido por mail.

     CÓMO CONFIGURARLO (una sola vez):
     1. Entrá a https://formspree.io/ y creá una cuenta gratuita.
     2. Creá un formulario nuevo y poné avanti.hqf@gmail.com como email
        de destino.
     3. Formspree te va a mandar un mail de confirmación a
        avanti.hqf@gmail.com — hay que abrirlo y confirmar, si no, no
        entrega los envíos.
     4. Formspree te da una URL tipo "https://formspree.io/f/xxxxabcd".
        Pegá esa URL completa acá abajo, reemplazando el placeholder.
     ------------------------------------------------------------------------ */
  const FORMSPREE_ENDPOINT = 'https://formspree.io/f/xyeyygja'; // ⚠️ reemplazar por tu endpoint real de Formspree

  async function sendRoundEmail(round, roundAnswers) {
    if (FORMSPREE_ENDPOINT.includes('TU_FORM_ID')) {
      console.warn('Formspree no está configurado todavía (falta reemplazar FORMSPREE_ENDPOINT en quiz.js). No se envió el mail de la ronda', round);
      return;
    }
    try {
      await fetch(FORMSPREE_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          _subject: `Mesa AR — Ronda ${round} completada`,
          ronda: round,
          nombre: roundAnswers.name,
          ...Object.fromEntries(QUESTIONS.map((q) => [q.key, roundAnswers[q.key]])),
        }),
      });
    } catch (err) {
      console.error('No se pudo enviar el mail de la ronda', round, err);
    }
  }

  window.addEventListener('quiz-round-submitted', (event) => {
    const { round, answers: roundAnswers } = event.detail;
    sendRoundEmail(round, roundAnswers);
  });

  const menuButton = document.getElementById('menu-button');
  const navMenu = document.getElementById('nav-menu');
  const quizSection = document.getElementById('quiz-section');
  const quizRoundsContainer = document.getElementById('quiz-rounds');
  const secretButton = document.getElementById('secret-button');
  const adminSection = document.getElementById('admin-section');
  const adminClose = document.getElementById('admin-close');
  const adminContent = document.getElementById('admin-content');

  // Guarda las respuestas de cada ronda. answers[1] = { name, color, lugar, musica }, etc.
  const answers = {};

  // Ícono simple (silueta) para el placeholder de imagen, sin depender de internet.
  const PLACEHOLDER_SVG = `
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 16.5L8.5 11L12 14.5L16 10L20 16.5" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="8" cy="8" r="1.5" fill="white"/>
      <rect x="3" y="4" width="18" height="16" rx="2" stroke="white" stroke-width="1.5"/>
    </svg>
  `;

  /* ------------------------------------------------------------------------
     Construcción de las 3 rondas (paso de preguntas + paso de resultado)
     ------------------------------------------------------------------------ */

  function buildRound(roundNumber) {
    answers[roundNumber] = {};

    const roundEl = document.createElement('div');
    roundEl.className = 'quiz-round';
    roundEl.dataset.round = String(roundNumber);
    if (roundNumber !== 1) roundEl.classList.add('hidden');

    /* ---- Paso 1: preguntas (nombre + las 3 preguntas) ---- */
    const stepQuestions = document.createElement('div');
    stepQuestions.className = 'quiz-step quiz-step-questions';

    const title = document.createElement('div');
    title.className = 'quiz-round-title';
    title.textContent = `Ronda ${roundNumber} de ${TOTAL_ROUNDS}`;
    stepQuestions.appendChild(title);

    // Pregunta 0: nombre (campo de texto libre)
    const nameFieldset = document.createElement('fieldset');
    nameFieldset.className = 'quiz-question';
    const nameLegend = document.createElement('legend');
    nameLegend.textContent = '¿Cuál es tu nombre?';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'quiz-name-input';
    nameInput.placeholder = 'Escribí tu nombre';
    nameInput.addEventListener('input', () => {
      answers[roundNumber].name = nameInput.value.trim();
      warning.textContent = '';
    });
    nameFieldset.appendChild(nameLegend);
    nameFieldset.appendChild(nameInput);
    stepQuestions.appendChild(nameFieldset);

    // Las 3 preguntas de opción múltiple
    QUESTIONS.forEach((q, qIndex) => {
      const fieldset = document.createElement('fieldset');
      fieldset.className = 'quiz-question';

      const legend = document.createElement('legend');
      legend.textContent = `${qIndex + 1}. ${q.legend}`;
      fieldset.appendChild(legend);

      const optionsWrap = document.createElement('div');
      optionsWrap.className = 'quiz-options';
      optionsWrap.dataset.question = q.key;

      q.options.forEach((optionLabel) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-option';
        btn.dataset.value = optionLabel;
        btn.textContent = optionLabel;
        optionsWrap.appendChild(btn);
      });

      fieldset.appendChild(optionsWrap);
      stepQuestions.appendChild(fieldset);

      optionsWrap.addEventListener('click', (event) => {
        const optBtn = event.target.closest('.quiz-option');
        if (!optBtn) return;
        optionsWrap.querySelectorAll('.quiz-option').forEach((b) => b.classList.remove('selected'));
        optBtn.classList.add('selected');
        answers[roundNumber][q.key] = optBtn.dataset.value;
        warning.textContent = '';
      });
    });

    const warning = document.createElement('p');
    warning.className = 'quiz-warning';
    stepQuestions.appendChild(warning);

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'quiz-submit';
    submitBtn.textContent = 'Enviar';
    stepQuestions.appendChild(submitBtn);

    /* ---- Paso 2: resultado (nombre + imagen + texto + continuar/final) ---- */
    const stepResult = document.createElement('div');
    stepResult.className = 'quiz-step quiz-step-result hidden';

    const resultNameLabel = document.createElement('div');
    resultNameLabel.className = 'result-name-label';
    resultNameLabel.textContent = 'Nombre';
    stepResult.appendChild(resultNameLabel);

    const resultNameValue = document.createElement('div');
    resultNameValue.className = 'result-name-value';
    stepResult.appendChild(resultNameValue);

    const resultImage = document.createElement('div');
    resultImage.className = 'result-image';
    resultImage.innerHTML = PLACEHOLDER_SVG;
    stepResult.appendChild(resultImage);

    const resultCaption = document.createElement('p');
    resultCaption.className = 'result-caption';
    resultCaption.textContent = 'Acá va un texto';
    stepResult.appendChild(resultCaption);

    const continueBtn = document.createElement('button');
    continueBtn.type = 'button';
    continueBtn.className = 'quiz-continue';
    continueBtn.textContent = 'Continuar';

    const finalText = document.createElement('p');
    finalText.className = 'result-final-text hidden';
    finalText.textContent = 'Todas las respuestas fueron enviadas';

    if (roundNumber < TOTAL_ROUNDS) {
      stepResult.appendChild(continueBtn);
    } else {
      continueBtn.classList.add('hidden');
      finalText.classList.remove('hidden');
      stepResult.appendChild(finalText);
    }

    roundEl.appendChild(stepQuestions);
    roundEl.appendChild(stepResult);

    // Envío de esta ronda
    submitBtn.addEventListener('click', () => {
      const nameOk = !!(answers[roundNumber].name && answers[roundNumber].name.length > 0);
      const questionsOk = QUESTIONS.every((q) => answers[roundNumber][q.key]);
      if (!nameOk || !questionsOk) {
        warning.textContent = 'Completá tu nombre y las 3 preguntas antes de enviar.';
        return;
      }

      resultNameValue.textContent = answers[roundNumber].name;

      window.dispatchEvent(new CustomEvent('quiz-round-submitted', {
        detail: { round: roundNumber, answers: answers[roundNumber] }
      }));

      stepQuestions.classList.add('hidden');
      stepResult.classList.remove('hidden');
      quizSection.querySelector('#quiz-scroll').scrollTo({ top: 0, behavior: 'smooth' });

      if (roundNumber === TOTAL_ROUNDS) {
        window.dispatchEvent(new CustomEvent('quiz-all-submitted', { detail: { answers } }));
      }
    });

    // Continuar a la siguiente ronda
    continueBtn.addEventListener('click', () => {
      roundEl.classList.add('hidden');
      const nextRound = quizRoundsContainer.querySelector(`.quiz-round[data-round="${roundNumber + 1}"]`);
      if (nextRound) {
        nextRound.classList.remove('hidden');
        quizSection.querySelector('#quiz-scroll').scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    return roundEl;
  }

  for (let r = 1; r <= TOTAL_ROUNDS; r++) {
    quizRoundsContainer.appendChild(buildRound(r));
  }

  /* ------------------------------------------------------------------------
     Menú hamburguesa (2 opciones: Realidad aumentada / Preguntas)
     ------------------------------------------------------------------------ */

  function openMenu() {
    navMenu.classList.remove('hidden');
    requestAnimationFrame(() => navMenu.classList.add('open'));
    menuButton.classList.add('open');
    menuButton.setAttribute('aria-expanded', 'true');
    navMenu.setAttribute('aria-hidden', 'false');
  }

  function closeMenu() {
    navMenu.classList.remove('open');
    menuButton.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
    navMenu.setAttribute('aria-hidden', 'true');
  }

  menuButton.addEventListener('click', () => {
    const isOpen = navMenu.classList.contains('open');
    if (isOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  document.addEventListener('click', (event) => {
    if (!navMenu.classList.contains('open')) return;
    if (navMenu.contains(event.target) || menuButton.contains(event.target)) return;
    closeMenu();
  });

  function showView(view) {
    navMenu.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });

    if (view === 'quiz') {
      quizSection.classList.remove('hidden');
      requestAnimationFrame(() => quizSection.classList.add('open'));
      quizSection.setAttribute('aria-hidden', 'false');
    } else {
      quizSection.classList.remove('open');
      quizSection.setAttribute('aria-hidden', 'true');
    }

    if (view === 'admin') {
      adminSection.classList.remove('hidden');
      requestAnimationFrame(() => adminSection.classList.add('open'));
      adminSection.setAttribute('aria-hidden', 'false');
    } else {
      adminSection.classList.remove('open');
      adminSection.setAttribute('aria-hidden', 'true');
    }
  }

  navMenu.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      showView(btn.dataset.view);
      closeMenu();
    });
  });

  /* ------------------------------------------------------------------------
     Sección secreta de respuestas
     ------------------------------------------------------------------------ */

  function renderAdminContent() {
    adminContent.innerHTML = '';
    for (let r = 1; r <= TOTAL_ROUNDS; r++) {
      const data = answers[r] || {};
      const complete = data.name && QUESTIONS.every((q) => data[q.key]);

      const block = document.createElement('div');
      block.className = 'admin-round';

      if (!complete) {
        block.innerHTML = `<div class="admin-empty">Ronda ${r}: sin completar</div>`;
        adminContent.appendChild(block);
        continue;
      }

      const nameEl = document.createElement('div');
      nameEl.className = 'admin-name';
      nameEl.textContent = data.name;
      block.appendChild(nameEl);

      QUESTIONS.forEach((q) => {
        const line = document.createElement('div');
        line.className = 'admin-answer';
        line.textContent = data[q.key];
        block.appendChild(line);
      });

      adminContent.appendChild(block);
    }
  }

  secretButton.addEventListener('click', () => {
    renderAdminContent();
    showView('admin');
  });

  adminClose.addEventListener('click', () => {
    showView('ar');
  });

  // Arranca mostrando la vista de Realidad aumentada (la que ya existía)
  showView('ar');
})();
