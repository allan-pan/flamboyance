import { useState } from "react";
import { Link } from "@tanstack/react-router";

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
            <Link
                to="/"
                className="absolute top-0 left-0 p-5 text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900"
            >
                ← home
            </Link>
            <div className="shadow-xl text-ctp-text bg-ctp-mantle outline outline-[clamp(1px,0.1cqw,2px)] outline-ctp-surface0 p-17 rounded-3xl">
                <div className="flex items-baseline justify-between w-full">
                    <h1 className="text-3xl font-bold ">{heading}</h1>
                    <Link
                        to={crossLinkTo}
                        className="text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900 mb-4"
                    >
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
                        className="border rounded-lg p-2 px-3 w-full border-ctp-surface2 focus:border-ctp-flamingo-900 focus:outline-none text-sm font-light"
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
                        className="border rounded-lg p-2 px-3 w-full border-ctp-surface2 focus:border-ctp-flamingo-900 focus:outline-none text-sm font-light"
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
                        className="text-light text-ctp-crust bg-ctp-flamingo-500 hover:bg-ctp-flamingo-700 font-semibold py-2 rounded-lg"
                        type="submit"
                        disabled={busy}
                    >
                        {buttonLabel}
                    </button>
                </form>
                {error && (
                    <p className="text-sm font-thin text-ctp-flamingo-600">
                        {error}
                    </p>
                )}
            </div>
        </div>
    );
}
