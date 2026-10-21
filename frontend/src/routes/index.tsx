import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useRef } from "react";
import { useSession } from "../useSession";

export const Route = createFileRoute("/")({
    component: Search,
});

function Search() {
    const inputRef = useRef<HTMLInputElement>(null);
    const navigate = useNavigate();
    const { user, checked } = useSession();

    function redirectToQuote(event: React.SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        const symbol = inputRef.current?.value ?? "";
        navigate({ to: "/quote/$symbol", params: { symbol } });
    }

    return (
        <div className="relative h-screen flex items-center justify-center">
            {checked &&
                (user ? (
                    <Link
                        to="/me"
                        className="absolute top-0 right-0 p-5 text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900 mb-4"
                    >
                        portfolio →
                    </Link>
                ) : (
                    <Link
                        to="/login"
                        className="absolute top-0 right-0 p-5 text-md font-thin text-ctp-flamingo-600 hover:text-ctp-flamingo-900 mb-4"
                    >
                        login →
                    </Link>
                ))}
            <form
                className="text-sm flex items-center"
                onSubmit={redirectToQuote}
            >
                <input
                    className="focus:outline-none w-23 text-ctp-text bg-ctp-surface1 rounded-lg px-2 py-1 mr-2 text"
                    autoFocus
                    autoComplete="off"
                    type="text"
                    id="symbol"
                    placeholder="symbol..."
                    ref={inputRef}
                />
                <button
                    className="text-ctp-osurface0 bg-ctp-flamingo-500 hover:bg-ctp-flamingo-700 px-2 py-1 rounded-lg"
                    type="submit"
                >
                    go
                </button>
            </form>
        </div>
    );
}
