import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CornerLink } from "./CornerLink";
import {
    errorTextClass,
    fieldClass,
    linkClass,
    pageTitleClass,
    panelClass,
    primaryButtonClass,
} from "./styles";

interface AuthFormProps {
    heading: string;
    crossLinkTo: "/login" | "/register";
    crossLinkLabel: string;
    buttonLabel: string;
    error: string | null;
    busy: boolean;
    onSubmit: (email: string, password: string) => void;
}

export function AuthForm({
    heading,
    crossLinkTo,
    crossLinkLabel,
    buttonLabel,
    error,
    busy,
    onSubmit,
}: AuthFormProps) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    return (
        <div className="flex flex-col max-w-sm mx-auto min-h-screen justify-center">
            <CornerLink to="/" side="left">
                ← home
            </CornerLink>
            <div className={`${panelClass} p-17 text-ctp-text`}>
                <div className="flex items-baseline justify-between w-full">
                    <h1 className={pageTitleClass}>{heading}</h1>
                    <Link to={crossLinkTo} className={`${linkClass} mb-4`}>
                        {crossLinkLabel}
                    </Link>
                </div>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        onSubmit(email, password);
                    }}
                    className="flex flex-col gap-2"
                >
                    <input
                        className={fieldClass}
                        id="email"
                        type="text"
                        value={email}
                        autoComplete="off"
                        required
                        autoFocus
                        placeholder="email"
                        onChange={(e) => setEmail(e.target.value)}
                    />
                    <input
                        className={fieldClass}
                        id="password"
                        type="password"
                        value={password}
                        autoComplete="off"
                        required
                        placeholder="•••••••••••••"
                        minLength={8}
                        maxLength={128}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                        className={`${primaryButtonClass} py-2`}
                        type="submit"
                        disabled={busy}
                    >
                        {buttonLabel}
                    </button>
                </form>
                {error && <p className={`text-sm ${errorTextClass}`}>{error}</p>}
            </div>
        </div>
    );
}
