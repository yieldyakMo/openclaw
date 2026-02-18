if (typeof window === "undefined") {
  const noopStorage = {
    getItem: (_key: string) => null,
    setItem: (_key: string, _value: string) => {},
    removeItem: (_key: string) => {},
    clear: () => {},
    key: (_index: number) => null,
    length: 0
  };

  Object.defineProperty(globalThis, "localStorage", {
    value: noopStorage,
    configurable: true
  });
}
