"use client";

import { useActionState } from "react";
import { login, type LoginState } from "@/app/admin/actions";

export const fieldCls =
  "bg-white h-11 w-full rounded-xl px-3.5 text-[0.95rem] shadow-[inset_0_0_0_1px_var(--color-lichen)] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--color-ink)] aria-[invalid=true]:shadow-[inset_0_0_0_1.5px_var(--color-alert)]";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        E-mail
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue={state.email}
          className={fieldCls}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Parolă
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={fieldCls}
        />
      </label>
      {state.error ? (
        <p role="alert" className="text-alert text-sm">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="capsule bg-ink text-porcelain hover:bg-ink-soft h-11 text-sm font-medium disabled:opacity-60"
      >
        {pending ? "Se verifică…" : "Intră în cont"}
      </button>
    </form>
  );
}
