// Пути к фирменным изображениям (файлы кладутся в website/public/brand/, см. docs/BRANDING.md).
// Если у вас другой формат (svg/webp), поменяйте расширение здесь.
export const BRAND = {
  logo: '/brand/logo.png',                  // логотип OSMIC (шапка)
  mascot: '/brand/mascot.png',              // большой арт маскота OSI (главная страница)
  mascotAvatar: '/brand/mascot-avatar.png', // квадратный аватар OSI (страницы входа/регистрации)
  orbit: '/brand/orbit.png',                // логотип валюты ORBIT (вместо текста «ORBIT»)
};

/** Картинка режима: website/public/brand/modes/{код режима}.png */
export const modeImage = (code: string) => `/brand/modes/${code}.png`;
