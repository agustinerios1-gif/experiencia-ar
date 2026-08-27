// Lógica del menú hamburguesa + panel de encuesta.
// Está separado de app.js a propósito: no toca nada de la lógica de
// cámara/AR, así que no hay riesgo de romper el tracking al modificar esto.

(function () {
  const menuButton = document.getElementById('menu-button');
  const quizPanel = document.getElementById('quiz-panel');
  const quizOverlay = document.getElementById('quiz-overlay');
  const quizClose = document.getElementById('quiz-close');

  // Guarda las respuestas elegidas, por si más adelante querés usarlas
  // (por ejemplo, para elegir qué modelo 3D mostrar según la respuesta).
  const answers = { color: null, lugar: null, musica: null };

  function openPanel() {
    quizPanel.classList.remove('hidden');
    quizOverlay.classList.remove('hidden');
    // Forzamos reflow para que la transición de transform se dispare bien
    // incluso si el panel acababa de sacarse la clase "hidden".
    requestAnimationFrame(() => {
      quizPanel.classList.add('open');
      quizOverlay.classList.add('visible');
    });
    menuButton.classList.add('open');
    menuButton.setAttribute('aria-expanded', 'true');
    quizPanel.setAttribute('aria-hidden', 'false');
  }

  function closePanel() {
    quizPanel.classList.remove('open');
    quizOverlay.classList.remove('visible');
    menuButton.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
    quizPanel.setAttribute('aria-hidden', 'true');
  }

  menuButton.addEventListener('click', () => {
    const isOpen = quizPanel.classList.contains('open');
    if (isOpen) {
      closePanel();
    } else {
      openPanel();
    }
  });

  quizClose.addEventListener('click', closePanel);
  quizOverlay.addEventListener('click', closePanel);

  // Selección de opciones: un botón activo por pregunta.
  document.querySelectorAll('.quiz-options').forEach((group) => {
    const questionKey = group.dataset.question;
    group.addEventListener('click', (event) => {
      const button = event.target.closest('.quiz-option');
      if (!button) return;

      group.querySelectorAll('.quiz-option').forEach((btn) => {
        btn.classList.remove('selected');
      });
      button.classList.add('selected');
      answers[questionKey] = button.dataset.value;

      // Disponible por si más adelante se quiere reaccionar a las
      // respuestas (por ejemplo, elegir un modelo 3D distinto).
      window.dispatchEvent(new CustomEvent('quiz-answer', {
        detail: { question: questionKey, value: button.dataset.value, answers }
      }));
    });
  });
})();
