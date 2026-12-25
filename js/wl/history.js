// Liste der letzten Lifts einer Sitzung (nur im Arbeitsspeicher).
export const HISTORY_MAX = 20;

export function createHistory(max = HISTORY_MAX) {
  let items = [];
  return {
    // Eine erneute Auswertung desselben Rueckblicks (gleiche id) ersetzt den Eintrag.
    add(entry) {
      const i = items.findIndex((e) => e.id === entry.id);
      if (i >= 0) items[i] = { ...items[i], ...entry, time: items[i].time };
      else items.unshift(entry);
      if (items.length > max) items = items.slice(0, max);
      return items;
    },
    remove(id) { items = items.filter((e) => e.id !== id); return items; },
    clear() { items = []; },
    list: () => items.slice(),
  };
}
