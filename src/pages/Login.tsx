import React, { useState } from 'react';
import { post, type User } from '../api';
import { Button, ErrorBox, Field, inputCls, useAction } from '../ui';

export default function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = await run(() => post<User>('/api/auth/login', { email, password }));
    if (u) onLogin(u);
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <form onSubmit={submit} className="bg-white w-full max-w-sm p-8 rounded-2xl border border-slate-100 card-shadow space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-benesse-green rounded-lg flex items-center justify-center text-white font-bold text-xl">B</div>
          <div>
            <h1 className="font-bold text-benesse-blue leading-tight">Benesse NR-1</h1>
            <p className="text-xs text-slate-500">Avaliação de fatores psicossociais</p>
          </div>
        </div>
        <Field label="E-mail"><input className={inputCls} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></Field>
        <Field label="Senha"><input className={inputCls} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        <ErrorBox error={error} />
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Entrando…' : 'Entrar'}</Button>
      </form>
    </div>
  );
}
