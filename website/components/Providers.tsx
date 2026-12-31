'use client';
import { usePathname } from 'next/navigation';
import { AccountsProvider, useAccounts } from '@/lib/accounts';
import { Header } from './Header';
import { Footer } from './Footer';

// key = активный токен: при смене аккаунта всё дерево страницы пересоздаётся,
// данные прошлого аккаунта в интерфейсе не остаются.
// На страницах входа ключ постоянный: данных аккаунта там нет, а сохранённый аккаунт может загрузиться сам
// (сервер снова ответил), пока человек вводит почту или код, — форма не должна сбрасываться.
const AUTH_PAGES = ['/login', '/register', '/forgot-password'];
function Shell({ children }: { children: React.ReactNode }) {
  const { active } = useAccounts();
  const auth = AUTH_PAGES.includes(usePathname());
  return (
    <>
      <Header />
      <main key={auth ? 'auth' : active?.token ?? 'guest'} className="mx-auto max-w-6xl px-4 pb-6 pt-8">{children}</main>
      <Footer />
    </>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AccountsProvider>
      <Shell>{children}</Shell>
    </AccountsProvider>
  );
}
