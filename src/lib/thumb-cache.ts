/**
 * Miniaturas ya achicadas, guardadas en la memoria del servidor (Carlos, 16 dic). Achicar una foto con sharp cuesta
 * ~70–90 ms de CPU de Vercel y las mismas fotos (el personal, el inventario) se piden desde muchos teléfonos: así se
 * achica cada una una sola vez por servidor. Cada foto nunca cambia (cada una tiene su propia ruta), así que no hay
 * nada que invalidar. Solo guarda el resultado: el permiso de cada usuario se sigue revisando en cada pedido.
 * Ver docs/OPTIMIZACION.md (16 dic).
 */
export class ThumbCache {
  private readonly items = new Map<string, Uint8Array>();
  private bytes = 0;

  constructor(
    private readonly maxItems = 400,
    private readonly maxBytes = 24 * 1024 * 1024,
  ) {}

  get(key: string): Uint8Array | undefined {
    const hit = this.items.get(key);
    if (hit) {
      // Lo más usado queda al final (se borra lo que lleva más tiempo sin pedirse).
      this.items.delete(key);
      this.items.set(key, hit);
    }
    return hit;
  }

  set(key: string, value: Uint8Array): void {
    if (value.byteLength > this.maxBytes) return;
    const old = this.items.get(key);
    if (old) {
      this.bytes -= old.byteLength;
      this.items.delete(key);
    }
    this.items.set(key, value);
    this.bytes += value.byteLength;
    while (this.items.size > this.maxItems || this.bytes > this.maxBytes) {
      const [oldest, data] = this.items.entries().next().value as [string, Uint8Array];
      this.items.delete(oldest);
      this.bytes -= data.byteLength;
    }
  }

  get size(): number {
    return this.items.size;
  }
}
