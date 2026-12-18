"use client";
export function LogoutButton() {
  async function out() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    window.location.assign("/");
  }
  return <button onClick={out} className="btn-ghost min-h-[40px] px-4 text-sm">Sair</button>;
}
