export function clampProgress(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function macroProgress(consumed: number, target: number) {
  if (!target || target <= 0) return 0;
  return clampProgress(consumed / target);
}

export function weekDates(selectedDate: string) {
  const selected = new Date(`${selectedDate}T12:00:00`);
  const day = selected.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(selected);
  monday.setDate(selected.getDate() + mondayOffset);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return {
      iso: date.toISOString().slice(0, 10),
      day: date.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 1),
      number: date.getDate()
    };
  });
}

export function shiftISODate(value: string, days: number) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}
