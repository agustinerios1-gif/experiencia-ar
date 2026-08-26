import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MindARThree } from 'mindar-image-three';

/* ============================================================================
   CONFIGURACIÓN — modificá estos valores según tu caso de uso
   ========================================================================== */

// Tamaño físico real del QR impreso, en metros. MindAR usa el ancho del
// target como unidad "1" en su sistema de coordenadas, así que este valor
// es el factor que convierte esas unidades a metros reales.
// Si tu QR mide 20cm x 20cm (como pide el proyecto por defecto), dejá 0.20.
// Si lo imprimís más grande o más chico, cambiá este número (en metros).
const MARKER_SIZE = 0.20; // 20 cm

// Escala general de la mesa 3D (además del efecto de MARKER_SIZE arriba).
// 1.0 = tamaño "natural" del modelo. Subilo o bajalo para ajustar el tamaño
// visual de la mesa respecto del QR.
const TABLE_SCALE = 3.0;

// Posición de la mesa relativa al centro del QR (origen 0,0,0).
// Unidades: "unidades de marcador" (1 unidad = ancho del QR = MARKER_SIZE).
// x: izquierda/derecha, y: arriba/abajo, z: hacia afuera del QR (hacia la cámara).
const TABLE_POSITION = { x: 0, y: 0, z: 0 };

// Rotación de la mesa en grados, sobre cada eje.
// Por defecto el modelo se apoya "acostado" sobre el plano del QR (rotado
// 90° en X) para que se vea de pie, parado sobre el marcador, en vez de
// flotando de canto o dada vuelta. Ajustá según la orientación real de tu modelo.
// Si tu mesa queda al revés o de costado, probá otros múltiplos de 90°:
// 0, 90, 180 ó 270 (equivalen a las 4 posiciones posibles al girar en X).
const TABLE_ROTATION = { x: 90, y: 0, z: 0 };

// Ruta al archivo .mind (target compilado a partir de la imagen del QR).
// Ver README.md → "Cómo generar el QR / target" para instrucciones.
const TARGET_SRC = './assets/targets/qr-target.mind';

// Ruta al modelo GLB de la mesa. Si el archivo no existe o falla al cargar,
// la app usa automáticamente una mesa de prueba hecha con geometrías de
// three.js (ver createFallbackTable()).
const TABLE_MODEL_SRC = './assets/models/mesa.glb';

/* ============================================================================
   ESTADO / REFERENCIAS DOM
   ========================================================================== */

const startScreen = document.getElementById('start-screen');
const startButton = document.getElementById('start-button');
const startError = document.getElementById('start-error');
const scanHint = document.getElementById('scan-hint');
const statusPill = document.getElementById('status-pill');
const arContainer = document.getElementById('ar-container');

let mindarThree = null;
let isRunning = false;

/* ============================================================================
   ARRANQUE: el usuario toca "Activar cámara"
   ========================================================================== */

startButton.addEventListener('click', async () => {
  if (isRunning) return;
  startButton.disabled = true;
  startError.textContent = '';

  try {
    await initAR();
    startScreen.classList.add('hidden');
    scanHint.classList.remove('hidden');
    isRunning = true;
  } catch (err) {
    console.error('Error iniciando AR:', err);
    startButton.disabled = false;
    startError.textContent = friendlyErrorMessage(err);
  }
});

function friendlyErrorMessage(err) {
  const msg = (err && err.message) ? err.message : String(err);

  // Mensajes específicos que ya armamos nosotros (target faltante, timeout,
  // etc.) se muestran tal cual, son más útiles que un mensaje genérico.
  if (msg.includes('marcador') || msg.includes('tardó demasiado')) {
    return msg;
  }
  if (msg.includes('Permission') || msg.includes('NotAllowed')) {
    return 'Necesitamos permiso de cámara. Revisá la configuración del navegador e intentá de nuevo.';
  }
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') {
    return 'Esta experiencia requiere HTTPS para usar la cámara.';
  }
  return `No se pudo iniciar la cámara en este dispositivo/navegador. Detalle: ${msg}`;
}

/* ============================================================================
   INICIALIZACIÓN DE MINDAR + THREE.JS
   ========================================================================== */

async function initAR() {
  // Chequeo previo: si el archivo .mind no existe o no carga, MindAR puede
  // quedarse "esperando" sin arrojar un error claro. Lo verificamos antes
  // de arrancar la cámara para poder mostrar un mensaje útil.
  await checkTargetFileExists(TARGET_SRC);

  mindarThree = new MindARThree({
    container: arContainer,
    imageTargetSrc: TARGET_SRC,

    // Cámara trasera (environment) explícitamente. En iOS/Safari es clave
    // no pedir "facingMode: exact" porque algunos dispositivos lo rechazan;
    // MindAR ya usa 'environment' por defecto internamente.
    uiScanning: false, // usamos nuestro propio overlay de "apuntá al QR"
    uiLoading: false,  // usamos nuestra propia pantalla de carga/inicio
    filterMinCF: 0.0001, // suaviza el jitter del tracking (menor = más suave, algo de latencia)
    filterBeta: 10,
    warmupTolerance: 2, // frames necesarios para confirmar detección (evita falsos positivos)
    missTolerance: 5,   // frames de tolerancia antes de considerar el marcador "perdido"
  });

  const { renderer, scene, camera } = mindarThree;

  // Configuración de renderer pensada para celulares: sin sombras por
  // defecto (se pueden activar más abajo si el dispositivo lo permite),
  // pixel ratio acotado para no reventar la GPU en pantallas de alta densidad.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Luces simples: una ambiental (rellena toda la escena de forma pareja,
  // barata en performance) y una direccional suave para dar volumen a la mesa.
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
  scene.add(ambientLight);

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
  directionalLight.position.set(0.5, 1, 0.5);
  scene.add(directionalLight);

  // El "anchor" es el grupo cuya transform sigue al marcador (el QR).
  // MindAR se encarga de mostrar/ocultar y mover este grupo automáticamente
  // cuando el target aparece, se mueve o desaparece de cámara.
  const anchor = mindarThree.addAnchor(0);

  // Grupo propio para poder aplicar nuestra escala/posición/rotación
  // configurables sin pisar la transform interna que maneja MindAR.
  const tableRoot = new THREE.Group();
  tableRoot.position.set(TABLE_POSITION.x, TABLE_POSITION.y, TABLE_POSITION.z);
  tableRoot.rotation.set(
    THREE.MathUtils.degToRad(TABLE_ROTATION.x),
    THREE.MathUtils.degToRad(TABLE_ROTATION.y),
    THREE.MathUtils.degToRad(TABLE_ROTATION.z)
  );
  // MARKER_SIZE convierte "unidades de marcador" a metros reales;
  // TABLE_SCALE es el ajuste artístico encima de eso.
  const finalScale = MARKER_SIZE * TABLE_SCALE;
  tableRoot.scale.setScalar(finalScale);

  anchor.group.add(tableRoot);

  // Mostramos/escondemos nuestro propio hint de UI en función de si el
  // target está siendo trackeado o no. anchor.group ya se oculta solo
  // internamente, pero además controlamos la UI (texto "apuntá al QR",
  // pill de estado) para que la experiencia se sienta prolija.
  anchor.onTargetFound = () => {
    scanHint.classList.add('hidden');
    setStatus('Mesa detectada');
  };
  anchor.onTargetLost = () => {
    scanHint.classList.remove('hidden');
    setStatus('Buscando QR…');
  };

  // Cargamos el modelo de la mesa (GLB si existe, si no, geometría de prueba).
  loadTableModel(tableRoot);

  // Si algo se traba en mindarThree.start() (cámara, carga del target,
  // inicialización del motor de tracking), no queremos que la app se
  // quede en silencio para siempre: after N segundos mostramos error.
  await withTimeout(
    mindarThree.start(),
    20000,
    'La cámara tardó demasiado en iniciar. Revisá la consola del navegador para más detalles.'
  );

  // Refuerzo: a veces MindAR mete un <div> contenedor con estilos inline
  // (width/height en px) entre #ar-container y el video/canvas, que puede
  // no coincidir exactamente con el viewport y dejar una franja negra.
  // Forzamos por JS que todo hijo directo cubra el 100% del contenedor.
  fixVideoCoverage();
  window.addEventListener('resize', fixVideoCoverage);
  window.addEventListener('orientationchange', () => setTimeout(fixVideoCoverage, 300));

  renderer.setAnimationLoop(() => {
    renderer.render(scene, camera);
  });

  setStatus('Buscando QR…');
}

function fixVideoCoverage() {
  const children = arContainer.querySelectorAll('video, canvas, div');
  children.forEach((el) => {
    el.style.position = 'absolute';
    el.style.top = '0';
    el.style.left = '0';
    el.style.width = '100%';
    el.style.height = '100%';
    el.style.objectFit = 'cover';
  });
}

async function checkTargetFileExists(url) {
  try {
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!res.ok) {
      throw new Error(
        `No se encontró el archivo de marcador (${url}) — status ${res.status}. ` +
        `Generá qr-target.mind (ver README, sección 6) y colocalo en esa ruta.`
      );
    }
  } catch (err) {
    // Si el fetch falla directamente (CORS, red, mixed content), avisamos igual.
    console.error('Error verificando el archivo de target:', err);
    throw new Error(
      `No se pudo cargar el archivo de marcador en "${url}". ` +
      `Verificá que exista, que la ruta sea correcta, y que se sirva por HTTPS. Detalle: ${err.message || err}`
    );
  }
}

function withTimeout(promise, ms, timeoutMessage) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

function setStatus(text) {
  statusPill.textContent = text;
  statusPill.classList.remove('hidden');
}

/* ============================================================================
   MODELO DE LA MESA: intenta cargar mesa.glb, si falla usa geometría de prueba
   ========================================================================== */

function loadTableModel(parentGroup) {
  const loader = new GLTFLoader();

  loader.load(
    TABLE_MODEL_SRC,
    (gltf) => {
      const model = gltf.scene;
      enableShadowsIfCheap(model);
      parentGroup.add(model);
    },
    undefined,
    (error) => {
      // No hay mesa.glb (o falló la carga): usamos la mesa de prueba.
      console.warn('No se pudo cargar mesa.glb, usando mesa de prueba:', error);
      const fallback = createFallbackTable();
      parentGroup.add(fallback);
    }
  );
}

function enableShadowsIfCheap(object3d) {
  // Sombras desactivadas por defecto (costosas en celulares de gama media/baja).
  // Si querés activarlas, poné renderer.shadowMap.enabled = true en initAR()
  // y descomentá lo de abajo, además de agregar una luz que castee sombra.
  object3d.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });
}

/**
 * Mesa de prueba simple: una superficie rectangular + 4 patas,
 * construida solo con geometrías de three.js, sin texturas externas.
 * Está pensada como placeholder liviano hasta que exista un mesa.glb real.
 * Todo el grupo mide ~1 unidad de ancho (antes de aplicar la escala del root),
 * o sea que con MARKER_SIZE=0.20 la mesa mide ~20cm de ancho por defecto.
 */
function createFallbackTable() {
  const group = new THREE.Group();

  const tableWidth = 1.0;
  const tableDepth = 0.6;
  const topThickness = 0.05;
  const legHeight = 0.5;
  const legThickness = 0.05;

  const woodMaterial = new THREE.MeshStandardMaterial({
    color: 0x8a5a34,
    roughness: 0.75,
    metalness: 0.05,
  });

  // Superficie
  const topGeometry = new THREE.BoxGeometry(tableWidth, topThickness, tableDepth);
  const top = new THREE.Mesh(topGeometry, woodMaterial);
  top.position.y = legHeight + topThickness / 2;
  group.add(top);

  // Patas
  const legGeometry = new THREE.BoxGeometry(legThickness, legHeight, legThickness);
  const legOffsetX = tableWidth / 2 - legThickness * 1.2;
  const legOffsetZ = tableDepth / 2 - legThickness * 1.2;

  const legPositions = [
    [ legOffsetX, legHeight / 2,  legOffsetZ],
    [-legOffsetX, legHeight / 2,  legOffsetZ],
    [ legOffsetX, legHeight / 2, -legOffsetZ],
    [-legOffsetX, legHeight / 2, -legOffsetZ],
  ];

  for (const [x, y, z] of legPositions) {
    const leg = new THREE.Mesh(legGeometry, woodMaterial);
    leg.position.set(x, y, z);
    group.add(leg);
  }

  return group;
}
