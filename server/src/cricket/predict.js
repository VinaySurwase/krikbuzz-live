export const BUCKETS = ['0-5', '6-10', '11+'];

export const bucketOf = (runs) => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');

// 10 for the right bucket, 3 for an adjacent one. "6-10" is adjacent to both ends; the ends are not adjacent to each other.
export function pointsFor(picked, actual) {
  if (picked === actual) return 10;
  return picked === '6-10' || actual === '6-10' ? 3 : 0;
}

// `last` is the most recent stored ball. An over is locked once any delivery of it exists.
export function isOpen(last, p) {
  if (!last) return true;
  if (p.innings !== last.innings) return p.innings > last.innings;
  return p.over > last.over;
}