// localStorage that may not be there (blocked by the browser, a private window): reading
// gives null and writing does nothing, instead of throwing.

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not kept: the setting lasts as long as the page
  }
}
