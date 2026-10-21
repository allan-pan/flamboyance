import { redirect } from "@tanstack/react-router";
import { OAUTH } from "./endpoints";

export async function redirectIfAuthed(): Promise<void> {
    let loggedIn = false;
    try {
        const res = await fetch(`${OAUTH}/me`);
        loggedIn = res.ok;
    } catch {}
    if (loggedIn) throw redirect({ to: "/me" });
}

export async function getJson<T>(url: string): Promise<T | null> {
    try {
        const res = await fetch(url);
        if (res.ok) return (await res.json()) as T;
    } catch {}
    return null;
}
