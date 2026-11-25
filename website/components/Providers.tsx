'use client';
import { AccountsProvider, useAccounts } from '@/lib/accounts';
import { Header } from './Header';
import { Footer } from './Footer';

// key = активный токен: при смене аккаунта всё дерево страницы пересоздаётся,
// данные прошлого аккаунта в интерфейсе не остаются.
function Shell({ children }: { children: React.ReactNode }) {
  const { active } = useAccounts();
  return (
    <>
      <Header />
      <main key={active?.token ?? 'guest'} className="mx-auto max-w-6xl px-4 pb-6 pt-8">{children}</main>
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
