/**
 * Правило для нового пароля; сервер проверяет то же самое (NewPassword.java). Предел в байтах, а не в символах:
 * bcrypt учитывает только первые 72 байта, а русская буква занимает два. Пустое поле — ещё не ошибка.
 */
export function newPasswordError(p: string): string {
  if (!p) return '';
  if (p.length < 8) return 'Не меньше 8 символов';
  if (new TextEncoder().encode(p).length > 72) return 'Не больше 72 байт: 72 латинских символа или 36 русских букв';
  return p.trim() ? '' : 'Пароль не может состоять только из пробелов';
}
