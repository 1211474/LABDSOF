import '@testing-library/jest-dom/vitest'

// Node 25+ enables a default (non-functional, unconfigured) global localStorage, which jsdom
// then doesn't override with its own working Storage implementation. Detect that case too, not
// just a missing localStorage, and install an in-memory stand-in either way.
const hasWorkingLocalStorage = window.localStorage && typeof window.localStorage.getItem === 'function'

if (!hasWorkingLocalStorage) {
  const store = new Map()
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
      clear: () => store.clear()
    }
  })
}
