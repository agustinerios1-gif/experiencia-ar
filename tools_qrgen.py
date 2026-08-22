"""
Generador de códigos QR minimalista, en Python puro, sin dependencias
externas de generación de QR (no hay acceso a internet en este entorno
para instalar librerías como qrcode/segno).

Implementa únicamente lo necesario para nuestro caso de uso:
- Modo de codificación: byte (sirve para cualquier texto ASCII/UTF-8 corto)
- Versiones 1 a 5 (21x21 hasta 37x37), un solo bloque de Reed-Solomon
- Nivel de corrección de errores: L (bajo) — da módulos más grandes para
  una cantidad de datos dada, que es justo lo que conviene para tracking.

Basado en el algoritmo estándar de ISO/IEC 18004 (estructura equivalente
a la de generadores QR open-source conocidos).
"""

# ---------------------------------------------------------------------------
# Tablas para versiones 1-5, nivel de corrección L (un solo bloque RS)
# (total_codewords, ec_codewords_per_block)
# ---------------------------------------------------------------------------
VERSION_TABLE_L = {
    1: (26, 7),
    2: (44, 10),
    3: (70, 15),
    4: (100, 20),
    5: (134, 26),
}

def _size_for_version(v):
    return 4 * v + 17


# ---------------------------------------------------------------------------
# Aritmética en GF(256) para Reed-Solomon (polinomio primitivo 0x11D)
# ---------------------------------------------------------------------------
def _rs_multiply(x, y):
    z = 0
    for i in reversed(range(8)):
        z = (z << 1) ^ ((z >> 7) * 0x11D)
        z ^= ((y >> i) & 1) * x
    return z & 0xFF


def _rs_compute_divisor(degree):
    result = [0] * (degree - 1) + [1]
    root = 1
    for _ in range(degree):
        for j in range(len(result)):
            result[j] = _rs_multiply(result[j], root)
            if j + 1 < len(result):
                result[j] ^= result[j + 1]
        root = _rs_multiply(root, 0x02)
    return result


def _rs_compute_remainder(data, divisor):
    result = [0] * len(divisor)
    for b in data:
        factor = b ^ result.pop(0)
        result.append(0)
        for i, coef in enumerate(divisor):
            result[i] ^= _rs_multiply(coef, factor)
    return result


# ---------------------------------------------------------------------------
# Construcción del bitstream de datos (modo byte)
# ---------------------------------------------------------------------------
def _encode_data_bits(text_bytes, version, data_codewords):
    bits = []

    def push(value, n):
        for i in reversed(range(n)):
            bits.append((value >> i) & 1)

    push(0b0100, 4)               # indicador de modo: byte
    push(len(text_bytes), 8)      # indicador de longitud (8 bits, válido para v1-9)
    for b in text_bytes:
        push(b, 8)

    capacity_bits = data_codewords * 8
    if len(bits) > capacity_bits:
        raise ValueError(
            f"El texto es demasiado largo para version {version} nivel L "
            f"({len(text_bytes)} bytes). Usá un texto más corto."
        )

    # Terminador (hasta 4 ceros)
    for _ in range(min(4, capacity_bits - len(bits))):
        bits.append(0)

    # Relleno hasta múltiplo de 8
    while len(bits) % 8 != 0:
        bits.append(0)

    # Bytes de relleno alternando 0xEC / 0x11
    codewords = [int(''.join(map(str, bits[i:i+8])), 2) for i in range(0, len(bits), 8)]
    pad_bytes = [0xEC, 0x11]
    i = 0
    while len(codewords) < data_codewords:
        codewords.append(pad_bytes[i % 2])
        i += 1

    return codewords


# ---------------------------------------------------------------------------
# Construcción de la matriz QR
# ---------------------------------------------------------------------------
class QR:
    def __init__(self, version):
        self.version = version
        self.size = _size_for_version(version)
        self.modules = [[False] * self.size for _ in range(self.size)]
        self.is_function = [[False] * self.size for _ in range(self.size)]

    def set(self, row, col, black, is_function=True):
        self.modules[row][col] = black
        if is_function:
            self.is_function[row][col] = True

    def _draw_finder(self, row, col):
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = row + dr, col + dc
                if 0 <= r < self.size and 0 <= c < self.size:
                    inner = max(abs(dr - 3), abs(dc - 3)) if (0 <= dr <= 6 and 0 <= dc <= 6) else None
                    if 0 <= dr <= 6 and 0 <= dc <= 6:
                        black = max(abs(dr - 3), abs(dc - 3)) != 2
                        self.set(r, c, black)
                    else:
                        self.set(r, c, False)  # separador blanco

    def _draw_alignment(self, row, col):
        for dr in range(-2, 3):
            for dc in range(-2, 3):
                black = max(abs(dr), abs(dc)) != 1
                self.set(row + dr, col + dc, black)

    def draw_function_patterns(self):
        n = self.size
        # Timing patterns
        for i in range(8, n - 8):
            black = (i % 2 == 0)
            self.set(6, i, black)
            self.set(i, 6, black)

        # Finder patterns + separadores
        self._draw_finder(0, 0)
        self._draw_finder(0, n - 7)
        self._draw_finder(n - 7, 0)

        # Alignment pattern (una sola, versiones 2-5 con este esquema)
        if self.version >= 2:
            pos = 4 * self.version + 10
            self._draw_alignment(pos, pos)

        # Reservar áreas de info de formato (se dibujan bits reales después)
        for i in range(9):
            self.is_function[8][i] = True
            self.is_function[i][8] = True
        for i in range(8):
            self.is_function[n - 1 - i][8] = True
            self.is_function[8][n - 1 - i] = True

        # Módulo oscuro fijo
        self.set(n - 8, 8, True)

    def draw_codewords(self, data_codewords):
        bits = []
        for cw in data_codewords:
            for i in reversed(range(8)):
                bits.append((cw >> i) & 1)

        n = self.size
        i = 0
        right = n - 1
        while right >= 1:
            if right == 6:
                right -= 1
            for vert in range(n):
                for j in range(2):
                    x = right - j
                    upward = ((right + 1) & 2) == 0
                    y = (n - 1 - vert) if upward else vert
                    if not self.is_function[y][x] and i < len(bits):
                        self.modules[y][x] = bool(bits[i])
                        i += 1
            right -= 2
        assert i == len(bits), f"placed {i} of {len(bits)} bits"

    def apply_mask(self, mask):
        n = self.size
        for y in range(n):
            for x in range(n):
                if self.is_function[y][x]:
                    continue
                if mask == 0:
                    invert = (y + x) % 2 == 0
                elif mask == 1:
                    invert = y % 2 == 0
                elif mask == 2:
                    invert = x % 3 == 0
                elif mask == 3:
                    invert = (y + x) % 3 == 0
                elif mask == 4:
                    invert = (y // 2 + x // 3) % 2 == 0
                elif mask == 5:
                    invert = (y * x) % 2 + (y * x) % 3 == 0
                elif mask == 6:
                    invert = ((y * x) % 2 + (y * x) % 3) % 2 == 0
                elif mask == 7:
                    invert = ((y + x) % 2 + (y * x) % 3) % 2 == 0
                if invert:
                    self.modules[y][x] = not self.modules[y][x]

    def draw_format_bits(self, ec_bits, mask):
        n = self.size
        data = (ec_bits << 3) | mask
        rem = data
        for _ in range(10):
            rem = (rem << 1) ^ ((rem >> 9) * 0x537)
        bits = ((data << 10) | rem) ^ 0x5412

        def bit(i):
            return (bits >> i) & 1

        # Copia 1 (alrededor del finder superior-izquierdo)
        for i in range(0, 6):
            self.modules[i][8] = bool(bit(i))          # col 8, filas 0-5 -> bits 0-5
        self.modules[7][8] = bool(bit(6))
        self.modules[8][8] = bool(bit(7))
        self.modules[8][7] = bool(bit(8))
        for i in range(0, 6):
            self.modules[8][i] = bool(bit(14 - i))      # fila 8, cols 0-5 -> bits 14..9 (descendente)

        # Copia 2 (bottom-left + top-right), redundante para robustez de lectura
        for i in range(0, 7):
            self.modules[n - 1 - i][8] = bool(bit(14 - i))  # col 8, filas n-1..n-7 -> bits 14..8 (descendente)
        for i in range(0, 8):
            self.modules[8][n - 8 + i] = bool(bit(7 - i))   # fila 8, cols n-8..n-1 -> bits 7..0 (descendente)

        self.modules[n - 8][8] = True  # módulo oscuro fijo


def _penalty_score(qr):
    n = qr.size
    m = qr.modules
    score = 0

    # Regla 1: corridas horizontales/verticales
    for y in range(n):
        run = 1
        for x in range(1, n):
            if m[y][x] == m[y][x - 1]:
                run += 1
            else:
                if run >= 5:
                    score += run - 2
                run = 1
        if run >= 5:
            score += run - 2
    for x in range(n):
        run = 1
        for y in range(1, n):
            if m[y][x] == m[y - 1][x]:
                run += 1
            else:
                if run >= 5:
                    score += run - 2
                run = 1
        if run >= 5:
            score += run - 2

    # Regla 2: bloques 2x2
    for y in range(n - 1):
        for x in range(n - 1):
            if m[y][x] == m[y][x+1] == m[y+1][x] == m[y+1][x+1]:
                score += 3

    # Regla 4: balance blanco/negro
    dark = sum(1 for y in range(n) for x in range(n) if m[y][x])
    total = n * n
    pct = dark * 100 // total
    prev = pct - (pct % 5)
    nxt = prev + 5
    score += min(abs(prev - 50), abs(nxt - 50)) // 5 * 10

    return score


def generate_qr_matrix(text, version=None, mask=None):
    """Devuelve (matrix_bool_2d, version_usada, mask_usada)."""
    text_bytes = text.encode('utf-8')

    versions_to_try = [version] if version else sorted(VERSION_TABLE_L.keys())
    last_err = None
    for v in versions_to_try:
        if v not in VERSION_TABLE_L:
            continue
        total_cw, ec_cw = VERSION_TABLE_L[v]
        data_cw = total_cw - ec_cw
        try:
            data_codewords = _encode_data_bits(text_bytes, v, data_cw)
        except ValueError as e:
            last_err = e
            continue

        divisor = _rs_compute_divisor(ec_cw)
        ec_codewords = _rs_compute_remainder(data_codewords, divisor)
        all_codewords = data_codewords + ec_codewords

        candidates = []
        masks_to_try = [mask] if mask is not None else range(8)
        for msk in masks_to_try:
            qr = QR(v)
            qr.draw_function_patterns()
            qr.draw_codewords(all_codewords)
            qr.apply_mask(msk)
            qr.draw_format_bits(0b01, msk)  # 01 = nivel L
            candidates.append((msk, qr))

        if mask is not None:
            chosen_mask, chosen_qr = candidates[0]
        else:
            chosen_mask, chosen_qr = min(
                candidates, key=lambda item: _penalty_score(item[1])
            )

        return chosen_qr.modules, v, chosen_mask

    raise ValueError(str(last_err) if last_err else "No se pudo generar el QR")


def render_png(matrix, path, module_px=10, quiet_zone=4):
    from PIL import Image
    n = len(matrix)
    size = (n + quiet_zone * 2) * module_px
    img = Image.new('L', (size, size), 255)
    px = img.load()
    for y in range(n):
        for x in range(n):
            if matrix[y][x]:
                for dy in range(module_px):
                    for dx in range(module_px):
                        px[(x + quiet_zone) * module_px + dx,
                           (y + quiet_zone) * module_px + dy] = 0
    img.save(path)
    return img


if __name__ == '__main__':
    import sys
    text = sys.argv[1] if len(sys.argv) > 1 else 'MESA-AR-TEST'
    out = sys.argv[2] if len(sys.argv) > 2 else 'qr-out.png'
    matrix, version, mask = generate_qr_matrix(text)
    render_png(matrix, out, module_px=20, quiet_zone=4)
    print(f"OK texto={text!r} version={version} mask={mask} tamaño={len(matrix)}x{len(matrix)} -> {out}")
