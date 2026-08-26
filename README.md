# Mesa AR — WebAR con QR como marcador

Experiencia de realidad aumentada 100% web (sin app nativa) que detecta un
código QR impreso mediante la cámara del celular y ancla una mesa 3D sobre
él, usando **three.js** para el render y **MindAR** para el tracking.

---

## 1. Decisión técnica: por qué MindAR (y no "detectar QR" con una librería de lectura de códigos)

Esto es importante entenderlo antes de tocar el código:

- Las librerías típicas para "leer QR" (`jsQR`, `ZXing`, la Barcode Detection
  API del navegador, etc.) **decodifican el contenido del QR**, pero no
  entregan una pose 3D estable (posición + rotación en el espacio) cuadro a
  cuadro. Sirven para saber *qué dice* el QR, no para *anclar un objeto 3D*
  sobre él de forma estable mientras movés el celular.
- Lo que se necesita acá es **tracking de marcador con pose 6DOF** (posición
  X/Y/Z + rotación), cuadro a cuadro, a 30+ fps, corriendo en el navegador.
- **AR.js** (marker-based, con marcadores tipo "Hiro" o "barcode") es una
  opción clásica, pero está prácticamente sin mantenimiento activo, tiene
  problemas de estabilidad en iOS Safari, y sus "barcode markers" no son QR
  estándar (son una codificación propia, más simple, no compatible con QR real).
- **MindAR** (open source, activamente mantenido, sin costo, sin servicios
  pagos) resuelve esto con **tracking de imagen** (Image Tracking):
  compila una imagen de referencia en un archivo `.mind` con sus puntos
  característicos (features), y en tiempo real reconoce esa imagen en el
  video de la cámara, calculando su pose 3D con buena estabilidad,
  corriendo con TensorFlow.js + WebGL, con buen rendimiento en celulares.
- **Un código QR es, para este propósito, una excelente imagen de
  referencia**: tiene mucho contraste y muchos puntos característicos
  (los patrones de esquina, el patrón de datos), lo cual lo hace un target
  de tracking muy estable. En este proyecto **usamos el QR como imagen
  target de MindAR**, no como un código que se "lee" — su contenido (la URL
  o texto que codifica) es irrelevante para el tracking; lo que importa es
  su patrón visual.

En resumen: **MindAR Image Tracking + la imagen del QR como target** es la
combinación que mejor equilibra compatibilidad móvil real (Safari/iOS y
Chrome/Android), estabilidad de tracking, facilidad de implementación,
rendimiento y costo cero (sin servicios pagos, todo corre client-side).

### Limitaciones importantes a tener en cuenta

- **iOS / Safari**:
  - Requiere HTTPS (o `localhost`) para pedir permiso de cámara — sin esto,
    `getUserMedia` falla directamente.
  - El permiso de cámara se debe pedir a partir de un **gesto del usuario**
    (por eso el botón "Activar cámara"; no se puede auto-iniciar la cámara
    al cargar la página).
  - Safari en iOS puede tener limitaciones de rendimiento en WebGL +
    TensorFlow.js corriendo en simultáneo con el video; por eso el proyecto
    evita sombras, luces múltiples y geometría/texturas pesadas por defecto.
  - Versiones viejas de iOS Safari pueden no soportar `getUserMedia`
    correctamente dentro de un `<iframe>` — probar siempre en pestaña
    completa del navegador, no embebido.
- **Android / Chrome**:
  - En general mejor soporte de WebGL y mejor rendimiento con
    TensorFlow.js que iOS Safari, pero varía muchísimo según la gama del
    dispositivo.
  - Algunos navegadores Android "in-app" (webview de Instagram, TikTok,
    etc.) restringen el acceso a la cámara — si el link se abre desde una
    red social, indicarle al usuario que lo abra en Chrome.
- **General**:
  - El tracking de imagen se puede perder con luz muy baja, QR muy chico
    en el encuadre, movimientos muy bruscos, o el QR parcialmente tapado.
  - Cuanto más contraste y nitidez tenga el QR impreso, mejor tracking.

---

## 2. Estructura del proyecto

```
/web-ar
│
├── index.html
├── style.css
├── app.js
│
├── assets/
│   ├── models/
│   │   └── mesa.glb          ← reemplazá acá tu modelo real (ver sección 6)
│   ├── textures/
│   └── targets/
│       └── qr-target.mind    ← generado por vos (ver sección 5)
│
└── README.md
```

> Nota: la carpeta `assets/targets/` y el archivo `qr-target.mind` **no
> vienen incluidos** — tenés que generarlos vos a partir de tu propio QR
> (instrucciones abajo). Sin ese archivo, la app no va a poder detectar
> nada.

---

## 3. Dependencias

No hace falta instalar nada con `npm` ni usar bundler. Todo se carga como
módulos ES nativos desde CDN, declarados en el `<script type="importmap">`
de `index.html`:

- **three.js** `0.160.0` (renderer, escena, cámara, geometrías, `GLTFLoader`)
- **mind-ar** `1.2.5` (`mindar-image-three`, integración directa con three.js)

Si preferís no depender de un CDN externo en producción, podés descargar
esos archivos y servirlos vos mismo, cambiando las rutas del `importmap`
por rutas locales (por ejemplo `./vendor/three.module.js`).

---

## 4. Cómo correr el proyecto

La cámara solo funciona en un **contexto seguro**: HTTPS, o `http://localhost`
(el navegador trata `localhost` como excepción segura, así que para probar
en tu propia compu con Chrome de escritorio alcanza con un server local
simple). Para probar **desde un celular** vas a necesitar HTTPS real (ver
sección siguiente).

### Opción rápida — servidor local (para desarrollo/escritorio)

Con Python (ya viene instalado en la mayoría de los sistemas):

```bash
cd web-ar
python3 -m http.server 8080
```

Abrí `http://localhost:8080` en Chrome de escritorio. Vas a ver la pantalla
inicial. (La cámara y el tracking real conviene probarlos en celular, ver
abajo.)

Con Node.js (alternativa):

```bash
cd web-ar
npx serve .
```

---

## 5. Cómo probarlo desde un celular (HTTPS obligatorio)

Tenés dos caminos simples, sin pagar nada:

### Opción A — Túnel HTTPS instantáneo (recomendado para probar rápido)

1. Corré el servidor local (sección anterior) en el puerto 8080.
2. Instalá y corré [ngrok](https://ngrok.com/) (tiene plan gratuito):
   ```bash
   ngrok http 8080
   ```
3. Ngrok te da una URL pública `https://algo-random.ngrok-free.app`.
4. Abrí esa URL directamente desde el navegador del celular (Safari en
   iPhone, Chrome en Android). Al ser HTTPS, el navegador va a poder pedir
   permiso de cámara sin problema.

Alternativas equivalentes a ngrok: Cloudflare Tunnel (`cloudflared tunnel`),
Tailscale Funnel, o localtunnel.

### Opción B — Deploy gratuito

Subí la carpeta `web-ar/` tal cual a un hosting estático gratuito con HTTPS
automático, por ejemplo:

- **GitHub Pages**
- **Netlify** (arrastrar y soltar la carpeta)
- **Vercel**

Cualquiera de estos te da una URL `https://...` lista para abrir desde el
celular.

---

## 6. Cómo generar e imprimir el QR usado como marcador

Recordá: **no importa qué texto/URL codifique el QR** — solo importa su
patrón visual, que es lo que MindAR usa como imagen de referencia para el
tracking.

> **Ya incluí en el proyecto un QR limpio y grande**, guardado en
> `assets/targets/qr-code.png` (580x580px, codifica el texto "MESA-AR-TEST").
> Tiene módulos grandes y buen contraste — mucho mejor para tracking que un
> QR denso con mucha data. Validé que es un QR 100% correcto y escaneable
> antes de incluirlo.
> **Importante:** yo no puedo compilar el `.mind` por vos — ese paso
> requiere el compilador oficial de MindAR, que corre en el navegador
> (usa WebGL/canvas del lado del cliente) y no es algo que pueda ejecutar
> desde este entorno. Es un paso de 1 minuto que tenés que hacer vos, así
> que seguí el punto 2 de abajo con el archivo que ya te dejé en el proyecto.

1. **Ya tenés el QR** (`assets/targets/qr-code.png`, incluido en el zip).
   Si más adelante querés reemplazarlo por otro, generalo con cualquier
   generador gratuito online, en PNG, con buen contraste (negro sobre
   blanco, sin logos superpuestos que tapen los patrones de esquina).

2. **Compilá esa imagen a un archivo `.mind`** usando la herramienta oficial
   de MindAR (gratuita, corre en el navegador, no hace falta instalar
   nada):
   - Entrá a **https://hiukim.github.io/mind-ar-js-doc/tools/compile/**
     (o buscá "MindAR image target compiler" si cambió la URL).
   - Subí `assets/targets/qr-code.png` (el mismo archivo que ya está en tu proyecto).
   - Click en "Start" / compilar.
   - Descargá el archivo resultante, va a llamarse algo como `targets.mind`.

3. **Renombralo y ubicalo** en tu proyecto:
   ```
   web-ar/assets/targets/qr-target.mind
   ```
   (la ruta ya está configurada en `app.js` en la constante `TARGET_SRC`).
   Sin este archivo específico, la app no va a detectar nada — el PNG solo
   no alcanza, MindAR necesita el `.mind` compilado.

4. **Imprimí el QR** (`qr-code.png`, el mismo que compilaste) en papel,
   procurando:
   - Buen tamaño: por defecto el proyecto asume **20cm x 20cm** — cuanto
     más grande, más lejos podés alejarte y seguir trackeando bien.
   - Buena impresión, sin brillos ni reflejos fuertes (evitar plástico
     laminado brillante si podés).
   - Superficie plana, sin arrugas.

> Importante: usá **la misma imagen** para compilar el `.mind` y para
> imprimir. Si compilás con una imagen y después imprimís una versión
> distinta (otro tamaño de "quiet zone", otro contenido codificado, etc.),
> el tracking puede degradarse porque los puntos característicos cambian.

### Cómo cambiar el tamaño físico esperado del QR

En `app.js`:

```javascript
const MARKER_SIZE = 0.20; // 20 cm, en metros
```

Si imprimís el QR más grande o más chico (por ejemplo 30cm x 30cm), cambiá
este valor a `0.30`. Este número es el que convierte las "unidades de
marcador" internas de MindAR a metros reales, y por lo tanto define la
escala real de todo lo que ancles al QR.

---

## 7. Cómo reemplazar la mesa de prueba por `mesa.glb`

Por defecto, si no existe `assets/models/mesa.glb` (o falla la carga), la
app dibuja automáticamente una mesa simple hecha con geometrías de
three.js (superficie + 4 patas), definida en `createFallbackTable()` dentro
de `app.js`. Esto es solo un placeholder.

Para usar tu propio modelo:

1. Conseguí o exportá tu modelo 3D en formato **`.glb`** (GLB binario,
   preferido sobre `.gltf` + archivos sueltos porque es un solo archivo,
   más simple de servir).
2. Procurá que sea liviano para celulares:
   - Idealmente menos de 5–10 MB.
   - Texturas no más grandes que 1024x1024 (2048x2048 como máximo si es
     realmente necesario).
   - Geometría optimizada (evitar millones de polígonos innecesarios).
3. Colocá el archivo en:
   ```
   web-ar/assets/models/mesa.glb
   ```
4. No hace falta tocar nada más — `app.js` ya intenta cargar
   `TABLE_MODEL_SRC = './assets/models/mesa.glb'` automáticamente vía
   `GLTFLoader`, y si lo encuentra, lo usa en vez del fallback.
5. Es muy probable que necesites ajustar escala/posición/rotación para que
   tu modelo quede bien apoyado y centrado sobre el QR — ver sección
   siguiente.

---

## 8. Cómo ajustar escala, posición y rotación de la mesa

Todo esto está centralizado en las primeras líneas de `app.js`:

```javascript
const MARKER_SIZE = 0.20;                 // tamaño real del QR impreso (metros)
const TABLE_SCALE = 1.0;                  // escala artística extra de la mesa
const TABLE_POSITION = { x: 0, y: 0, z: 0 };   // desplazamiento respecto al centro del QR
const TABLE_ROTATION = { x: -90, y: 0, z: 0 }; // rotación en grados (X, Y, Z)
```

- **`TABLE_SCALE`**: subilo (por ejemplo `1.5`) si tu modelo se ve muy
  chico respecto al QR, bajalo (`0.6`) si se ve demasiado grande.
- **`TABLE_POSITION`**: las unidades están expresadas en "unidades de
  marcador" (1 unidad = el ancho del QR). Por ejemplo, `{ x: 0.5, y: 0, z: 0 }`
  desplaza la mesa medio QR de ancho hacia un costado. El origen `(0,0,0)`
  es siempre el centro del QR.
- **`TABLE_ROTATION`**: en grados. El QR está "acostado" en el plano
  horizontal (como una hoja en el piso o una mesa), así que por defecto se
  rota `-90°` en X para que los modelos exportados "parados" (eje Y hacia
  arriba) queden de pie sobre el QR en vez de tirados de costado. Si tu
  modelo GLB ya viene orientado distinto, ajustá estos valores probando.

---

## 9. Rendimiento — qué se hizo para que ande fluido en celular

- Sin sombras activadas por defecto (`shadowMap` apagado).
- Solo 2 luces (ambient + 1 direccional), nada de arreglos de luces.
- `pixelRatio` acotado a un máximo de 2 (evita renderizar a resoluciones
  absurdas en celulares con pantallas muy densas).
- Mesa de prueba con geometría mínima (cajas simples), sin texturas.
- `warmupTolerance` / `missTolerance` configurados para evitar
  falsos positivos/negativos sin sacrificar fluidez.
- Recomendación al reemplazar por `mesa.glb`: mantenerlo liviano (ver
  sección 7).

---

## 10. Flujo de la experiencia (resumen)

```
ABRIR WEB
  ↓
Pantalla "Escaneá el código QR para comenzar" + botón "Activar cámara"
  ↓
Usuario toca el botón → se pide permiso de cámara trasera
  ↓
Video de cámara a pantalla completa + indicación "Apuntá al QR"
  ↓
MindAR detecta el QR (Image Tracking) → onTargetFound
  ↓
La mesa 3D aparece anclada al QR, con su escala/posición/rotación configuradas
  ↓
Usuario mueve el celular → la mesa se ve desde distintos ángulos (pose 6DOF)
  ↓
Si el QR sale de cuadro → onTargetLost → la mesa se oculta automáticamente
```
