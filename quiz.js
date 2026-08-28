// Lógica del menú hamburguesa + sección de Preguntas (3 rondas).
// Está separado de app.js a propósito: no toca nada de la lógica de
// cámara/AR, así que no hay riesgo de romper el tracking al modificar esto.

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

  const menuButton = document.getElementById('menu-button');
  const navMenu = document.getElementById('nav-menu');
  const quizSection = document.getElementById('quiz-section');
  const quizRoundsContainer = document.getElementById('quiz-rounds');
  const quizDone = document.getElementById('quiz-done');

  // Guarda las respuestas de cada ronda. answers[1] = { color, lugar, musica }, etc.
  const answers = {};

  /* ------------------------------------------------------------------------
     Construcción de las 3 rondas de preguntas (misma estructura x3)
     ------------------------------------------------------------------------ */

  function buildRound(roundNumber) {
    answers[roundNumber] = {};

    const roundEl = document.createElement('div');
    roundEl.className = 'quiz-round';
    roundEl.dataset.round = String(roundNumber);
    if (roundNumber !== 1) roundEl.classList.add('hidden');

    const title = document.createElement('div');
    title.className = 'quiz-round-title';
    title.textContent = `Ronda ${roundNumber} de ${TOTAL_ROUNDS}`;
    roundEl.appendChild(title);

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
      roundEl.appendChild(fieldset);
    });

    const warning = document.createElement('p');
    warning.className = 'quiz-warning';
    roundEl.appendChild(warning);

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'quiz-submit';
    submitBtn.textContent = 'Enviar';
    roundEl.appendChild(submitBtn);

    // Selección de opciones dentro de esta ronda
    roundEl.querySelectorAll('.quiz-options').forEach((group) => {
      const questionKey = group.dataset.question;
      group.addEventListener('click', (event) => {
        const optBtn = event.target.closest('.quiz-option');
        if (!optBtn) return;
        group.querySelectorAll('.quiz-option').forEach((b) => b.classList.remove('selected'));
        optBtn.classList.add('selected');
        answers[roundNumber][questionKey] = optBtn.dataset.value;
        warning.textContent = '';
      });
    });

    // Envío de esta ronda
    submitBtn.addEventListener('click', () => {
      const answered = QUESTIONS.every((q) => answers[roundNumber][q.key]);
      if (!answered) {
        warning.textContent = 'Respondé las 3 preguntas antes de enviar.';
        return;
      }

      window.dispatchEvent(new CustomEvent('quiz-round-submitted', {
        detail: { round: roundNumber, answers: answers[roundNumber] }
      }));

      if (roundNumber < TOTAL_ROUNDS) {
        roundEl.classList.add('hidden');
        const nextRound = quizRoundsContainer.querySelector(`.quiz-round[data-round="${roundNumber + 1}"]`);
        if (nextRound) {
          nextRound.classList.remove('hidden');
          quizSection.querySelector('#quiz-scroll').scrollTo({ top: 0, behavior: 'smooth' });
        }
      } else {
        roundEl.classList.add('hidden');
        quizDone.classList.remove('hidden');
        window.dispatchEvent(new CustomEvent('quiz-all-submitted', { detail: { answers } }));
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

  // Cerrar el menú si se toca afuera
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
  }

  navMenu.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      showView(btn.dataset.view);
      closeMenu();
    });
  });

  // Arranca mostrando la vista de Realidad aumentada (la que ya existía)
  showView('ar');
})();
