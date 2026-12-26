export const formatAlbumDates = (start: string, end: string): string => {
  if (!start) return '';
  const format = (value: string) =>
    new Intl.DateTimeFormat('es-MX', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00Z`));
  const first = format(start);
  const result =
    !end || end.slice(0, 7) === start.slice(0, 7)
      ? first
      : `${first} – ${format(end)}`;
  return result.charAt(0).toUpperCase() + result.slice(1);
};
