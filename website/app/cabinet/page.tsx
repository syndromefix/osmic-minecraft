'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAccounts } from '@/lib/accounts';
import { PlayerHead } from '@/components/PlayerHead';
import { RankBadge, RankNick } from '@/components/NickName';
import { StatusForm } from '@/components/cabinet/StatusForm';
import { PrivacyForm } from '@/components/cabinet/PrivacyForm';
import { SkinUpload } from '@/components/cabinet/SkinUpload';
import { FriendsPanel } from '@/components/cabinet/FriendsPanel';
import { Orbit } from '@/components/Orbit';
import { NicknameForm } from '@/components/cabinet/NicknameForm';
import { SecurityForm } from '@/components/cabinet/SecurityForm';
import { OrbitHistory } from '@/components/cabinet/OrbitHistory';
import { SocialsForm } from '@/components/cabinet/SocialsForm';
import { ArrowRightIcon } from '@/components/Icons';
import { CardTitle } from '@/components/ui';
import { ShieldIcon } from '@/components/Icons';

export default function Cabinet() {
  const router = useRouter();
  const { ready, active, signOut } = useAccounts();

  useEffect(() => { if (ready && !active) router.replace('/login'); }, [ready, active, router]);

  if (!ready || !active) return <div className="panel h-48 animate-pulse" />;
  const me = active.me;

  return (
    <div className="space-y-6">
      <section className="rise panel relative isolate overflow-hidden p-6 sm:p-8">
        <div aria-hidden className="absolute -right-24 -top-28 -z-10 h-80 w-80 rounded-full bg-accent/20 blur-3xl" />
        <div className="flex flex-wrap items-center gap-6">
          <PlayerHead nick={me.nickname} skinVersion={me.skinVersion} size={96} />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-black tracking-tight [overflow-wrap:anywhere] sm:text-4xl"><RankNick nick={me.nickname} rank={me.rank} /></h1>
            <div className="mt-2 flex flex-wrap items-center gap-2"><RankBadge rank={me.rank} /><span className="text-xs text-mute">с {new Date(me.registeredAt).toLocaleDateString('ru-RU')}</span></div>
            <Link href={`/player/${me.nickname}`} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-sky transition hover:gap-2.5">Открыть публичный профиль <ArrowRightIcon size={15} /></Link>
          </div>
          <div className="w-full rounded-2xl border border-accent/25 bg-gradient-to-br from-accent/25 via-accent/10 to-transparent p-5 sm:w-auto sm:min-w-[260px]">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-mute">Баланс</p>
            <p className="mt-1 text-3xl font-black"><Orbit amount={me.orbitBalance} size={26} /></p>
            <div className="mt-4 flex gap-2">
              <Link href="/topup" className="btn btn-primary !px-4 !py-2 !text-xs">Пополнить</Link>
              <Link href="/shop" className="btn btn-ghost !px-4 !py-2 !text-xs">Магазин</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <StatusForm />
          <NicknameForm />
          <SkinUpload />
          <SocialsForm />
          <div className="panel p-6">
            <CardTitle icon={<ShieldIcon size={18} />}>Аккаунт</CardTitle>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-mute">Почта</dt><dd className="truncate">{me.email}</dd></div>
              <div className="flex justify-between"><dt className="text-mute">Почта подтверждена</dt><dd className={me.emailVerified ? 'font-semibold text-ok' : 'font-semibold text-err'}>{me.emailVerified ? 'да' : 'нет'}</dd></div>
            </dl>
            <button onClick={() => signOut(active.token)} className="btn btn-ghost mt-5">Выйти из аккаунта</button>
            <p className="mt-4 text-xs text-mute">Пароль и почту можно сменить в блоке «Безопасность».</p>
          </div>
        </div>
        <div className="space-y-5">
          <OrbitHistory />
          <SecurityForm />
          <PrivacyForm />
          <FriendsPanel />
        </div>
      </section>
    </div>
  );
}
