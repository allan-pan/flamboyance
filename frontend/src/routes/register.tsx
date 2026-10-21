import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { redirectIfAuthed } from "../api";
import { OAUTH } from "../endpoints";
import { AuthForm } from "../AuthForm";

export const Route = createFileRoute("/register")({
    beforeLoad: redirectIfAuthed,
    component: RegisterPage,
});

function RegisterPage() {
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<boolean>(false);

    const registerAccount = async (email: string, password: string) => {
        setError(null);
        setBusy(true);

        try {
            const res = await fetch(`${OAUTH}/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password }),
            });
            if (res.status === 201) {
                navigate({ to: "/login" });
            } else if (res.status === 409) {
                setError("email already used");
            } else if (res.status === 422) {
                setError("invalid email or password");
            } else {
                setError("error, try again");
            }
        } catch {
            setError("server down");
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthForm
            heading="register"
            crossLinkTo="/login"
            crossLinkLabel="login →"
            buttonLabel="register"
            error={error}
            busy={busy}
            onSubmit={registerAccount}
        />
    );
}
