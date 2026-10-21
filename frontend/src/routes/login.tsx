import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { redirectIfAuthed } from "../api";
import { OAUTH } from "../endpoints";
import { AuthForm } from "../AuthForm";

export const Route = createFileRoute("/login")({
    beforeLoad: redirectIfAuthed,
    component: LoginPage,
});

function LoginPage() {
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<boolean>(false);

    const loginAccount = async (email: string, password: string) => {
        setError(null);
        setBusy(true);

        try {
            const response = await fetch(`${OAUTH}/login`, {
                method: "POST",
                body: new URLSearchParams({ username: email, password }),
            });
            if (response.status == 401) {
                setError("incorrect email or password");
                return;
            }
            if (!response.ok) {
                setError("something went wrong");
                return;
            }
            navigate({ to: "/me" });
        } catch (error) {
            setError(String(error));
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthForm
            heading="login"
            crossLinkTo="/register"
            crossLinkLabel="register →"
            buttonLabel="login"
            error={error}
            busy={busy}
            onSubmit={loginAccount}
        />
    );
}
