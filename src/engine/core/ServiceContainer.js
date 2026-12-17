/**
 * Lightweight Dependency Injection Container (DIP — SOLID).
 */
export class ServiceContainer {
  constructor() {
    this._instances = new Map();
  }

  register(key, instance) {
    this._instances.set(key, instance);
    return this;
  }

  resolve(key) {
    if (!this._instances.has(key)) {
      throw new Error(`[ServiceContainer] Missing service: ${key}`);
    }
    return this._instances.get(key);
  }

  has(key) {
    return this._instances.has(key);
  }
}
