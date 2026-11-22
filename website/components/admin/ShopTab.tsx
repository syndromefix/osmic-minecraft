'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Card, FormBox, Loading, Msg, Row, Table, useAction, useRes } from './ui';

const TYPES: [string, string][] = [['pet', 'Питомец'], ['wings', 'Крылья'], ['aura', 'Аура'], ['hands', 'Руки'], ['legs', 'Ноги'], ['head', 'Голова'], ['effect', 'Эффект']];

export function ShopTab({ token }: { token: string }) {
  const items = useRes<Row[]>(token, '/admin/shop/items');
  const privs = useRes<Row[]>(token, '/admin/shop/privileges');
  const pkgs = useRes<Row[]>(token, '/admin/shop/packages');
  const settings = useRes<Record<string, string>>(token, '/admin/settings');
  const { msg, busy, run, call } = useAction(token);
  const [item, setItem] = useState<Row | null>(null);
  const [priv, setPriv] = useState<Row | null>(null);
  const [pkg, setPkg] = useState<Row | null>(null);
  const act = (fn: () => Promise<unknown>, reload: () => Promise<void>, ok: string) => run(async () => { await fn(); await reload(); }, ok);
  const camelItem = (r: Row) => ({ code: r.code, name: r.name, description: r.description, type: r.type, priceOrbit: r.price_orbit, sortOrder: r.sort_order, active: r.active });
  const camelPkg = (r: Row) => ({ code: r.code, name: r.name, orbitAmount: r.orbit_amount, bonusOrbit: r.bonus_orbit, priceMinor: r.price_minor, currency: r.currency, sortOrder: r.sort_order, active: r.active });

  async function uploadImage(code: string, file: File | undefined) {
    if (!file) return;
    const form = new FormData(); form.append('file', file);
    await act(() => api(`/admin/shop/items/${encodeURIComponent(code)}/image`, { token, method: 'PUT', form }), items.reload, 'Картинка загружена');
  }

  return (
    <div className="space-y-4"><Msg msg={msg} />
      <Card title="Настройки экономики">
        <Loading error={settings.error} data={settings.data} />
        {settings.data && (<div className="grid gap-4 sm:grid-cols-2">
          {([['nickname_change_cost', 'Стоимость смены ника (ORBIT)'], ['nickname_change_cooldown_days', 'Пауза между сменами ника (дней)']] as const).map(([k, l]) => (
            <FormBox key={k} busy={busy} submitLabel="Сохранить" initial={{ value: settings.data![k] }} fields={[{ key: 'value', label: l, type: 'number' }]}
              onSubmit={(v) => act(() => call('/admin/settings', 'PUT', { key: k, value: String(v.value) }), settings.reload, 'Настройка сохранена')} />))}
        </div>)}
      </Card>

      <Card title="Разбан и размут (товары магазина)">
        <p className="text-xs text-mute">Игрок выбирает своё активное наказание и покупает его снятие. «Продаётся» включает товар в магазине; цена задаётся здесь. Запретить выкуп конкретного наказания можно при его выдаче.</p>
        <Loading error={settings.error} data={settings.data} />
        {settings.data && (<div className="grid gap-4 sm:grid-cols-2">
          {([['unban', 'Разбан'], ['unmute', 'Размут']] as const).map(([k, l]) => (
            <FormBox key={k} busy={busy} submitLabel={`Сохранить «${l}»`} initial={{ price: settings.data![`${k}_cost`], enabled: settings.data![`${k}_enabled`] === '1' }}
              fields={[{ key: 'price', label: `Цена: ${l} (ORBIT)`, type: 'number' }, { key: 'enabled', label: 'Продаётся', type: 'checkbox' }]}
              onSubmit={(v) => act(async () => { await call('/admin/settings', 'PUT', { key: `${k}_cost`, value: String(v.price ?? 0) }); await call('/admin/settings', 'PUT', { key: `${k}_enabled`, value: v.enabled ? '1' : '0' }); }, settings.reload, `${l}: сохранено`)} />))}
        </div>)}
      </Card>

      <Card title="Плащ (покупается один раз, потом игрок загружает любые плащи)">
        <Loading error={settings.error} data={settings.data} />
        {settings.data && <FormBox busy={busy} submitLabel="Сохранить цену плаща" initial={{ value: settings.data['cape_price'] }} fields={[{ key: 'value', label: 'Цена плаща (ORBIT, 0 = не продаётся)', type: 'number' }]}
          onSubmit={(v) => act(() => call('/admin/settings', 'PUT', { key: 'cape_price', value: String(v.value ?? 0) }), settings.reload, 'Цена плаща сохранена')} />}
      </Card>

      <Card title="Привилегии в магазине (пустая цена = не продаётся)">
        <Loading error={privs.error} data={privs.data} />
        {privs.data && <Table rows={privs.data} cols={[['name', 'Привилегия'], ['price_orbit', 'Цена'], ['description', 'Описание / особенности']]} actions={(r) => r.code === 'player' ? null : <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setPriv(r)}>Изменить</button>} />}
        {priv && <FormBox busy={busy} submitLabel="Сохранить" initial={{ priceOrbit: priv.price_orbit, description: priv.description }} onCancel={() => setPriv(null)}
          fields={[{ key: 'priceOrbit', label: `Цена «${priv.name}» (ORBIT)`, type: 'number' }, { key: 'description', label: 'Особенности (каждая с новой строки)', type: 'textarea' }]}
          onSubmit={(v) => act(() => call(`/admin/shop/privileges/${priv.code}`, 'PUT', v).then(() => setPriv(null)), privs.reload, 'Сохранено')} />}
      </Card>

      <Card title={item ? `Предмет: ${item.name ?? 'новый'}` : 'Новый предмет'}>
        <FormBox busy={busy} submitLabel={item?.code ? 'Сохранить' : 'Создать'} initial={item ? camelItem(item) : { type: 'pet', active: true, sortOrder: 0 }} onCancel={item ? () => setItem(null) : undefined}
          fields={[{ key: 'code', label: 'Код (a-z, 0-9, _)', readOnly: !!item?.code }, { key: 'name', label: 'Название' }, { key: 'type', label: 'Тип', type: 'select', options: TYPES }, { key: 'priceOrbit', label: 'Цена (ORBIT)', type: 'number' },
            { key: 'description', label: 'Описание' }, { key: 'sortOrder', label: 'Порядок', type: 'number' }, { key: 'active', label: 'В продаже', type: 'checkbox' }]}
          onSubmit={(v) => act(() => item?.code ? call(`/admin/shop/items/${item.code}`, 'PUT', v) : call('/admin/shop/items', 'POST', v), items.reload, 'Сохранено').then(() => setItem(null))} />
      </Card>
      <Card title="Предметы"><p className="text-xs text-mute">Картинка предмета: PNG, JPG, GIF или WebP до 512 КБ (лучше 512×512, прозрачный фон). Анимированные GIF/APNG/WebP воспроизводятся как есть; статичной картинке сайт добавляет анимацию по типу (крылья «машут», питомец «подпрыгивает»…).</p><Loading error={items.error} data={items.data} />
        {items.data && <Table rows={items.data} cols={[['name', 'Название'], ['type', 'Тип'], ['price_orbit', 'Цена'], ['active', 'В продаже'], ['has_image', 'Картинка'], ['image_animated', 'GIF/анимация'], ['has_texture', 'Текстура плаща']]}
          actions={(r) => <div className="flex items-center justify-end gap-1">
            <label className="btn btn-ghost !px-2 !py-1 !text-[11px] cursor-pointer">Картинка<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={(e) => uploadImage(r.code, e.target.files?.[0])} /></label>
            {r.has_image && <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => act(() => call(`/admin/shop/items/${r.code}/image`, 'DELETE'), items.reload, 'Картинка удалена')}>✕</button>}
            <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setItem(r)}>Изменить</button></div>} />}</Card>

      <Card title={pkg ? `Пакет: ${pkg.name ?? 'новый'}` : 'Новый пакет пополнения'}>
        <FormBox busy={busy} submitLabel={pkg?.code ? 'Сохранить' : 'Создать'} initial={pkg ? camelPkg(pkg) : { currency: 'RUB', active: true, sortOrder: 0, bonusOrbit: 0 }} onCancel={pkg ? () => setPkg(null) : undefined}
          fields={[{ key: 'code', label: 'Код', readOnly: !!pkg?.code }, { key: 'name', label: 'Название' }, { key: 'orbitAmount', label: 'ORBIT', type: 'number' }, { key: 'bonusOrbit', label: 'Бонус ORBIT', type: 'number' },
            { key: 'priceMinor', label: 'Цена в копейках/центах', type: 'number' }, { key: 'currency', label: 'Валюта (RUB, USD…)' }, { key: 'sortOrder', label: 'Порядок', type: 'number' }, { key: 'active', label: 'Активен', type: 'checkbox' }]}
          onSubmit={(v) => act(() => pkg?.code ? call(`/admin/shop/packages/${pkg.code}`, 'PUT', v) : call('/admin/shop/packages', 'POST', v), pkgs.reload, 'Сохранено').then(() => setPkg(null))} />
      </Card>
      <Card title="Пакеты пополнения"><Loading error={pkgs.error} data={pkgs.data} />
        {pkgs.data && <Table rows={pkgs.data} cols={[['name', 'Название'], ['orbit_amount', 'ORBIT'], ['bonus_orbit', 'Бонус'], ['price_minor', 'Цена (мин. ед.)'], ['currency', 'Валюта'], ['active', 'Активен']]} actions={(r) => <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setPkg(r)}>Изменить</button>} />}</Card>
    </div>
  );
}
