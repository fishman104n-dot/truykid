/**
 * Generic Object Pool to eliminate runtime GC pauses for particles, tracers, decals & shells.
 */
export class ObjectPool {
  constructor(factoryFn, resetFn, initialSize = 16, maxSize = 128) {
    this._factory = factoryFn;
    this._reset = resetFn;
    this._maxSize = maxSize;
    this._free = [];
    for (let i = 0; i < initialSize; i++) {
      this._free.push(this._factory());
    }
  }

  acquire() {
    return this._free.length > 0 ? this._free.pop() : this._factory();
  }

  release(obj) {
    if (!obj) return;
    if (this._reset) this._reset(obj);
    if (this._free.length < this._maxSize) {
      this._free.push(obj);
    }
  }

  get available() {
    return this._free.length;
  }
}
