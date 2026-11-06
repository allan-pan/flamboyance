import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { useSession } from "../useSession";
import { CornerLink } from "../CornerLink";
import { inputBaseClass, primaryButtonClass } from "../styles";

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
                    <CornerLink to="/me" side="right">
                        portfolio →
                    </CornerLink>
                ) : (
                    <CornerLink to="/login" side="right">
                        login →
                    </CornerLink>
                ))}
            <form
                className="text-sm flex items-center"
                onSubmit={redirectToQuote}
            >
                <input
                    className={`${inputBaseClass} w-23 px-2 py-1 mr-2`}
                    autoFocus
                    autoComplete="off"
                    type="text"
                    id="symbol"
                    placeholder="symbol..."
                    ref={inputRef}
                />
                <button
                    className={`${primaryButtonClass} px-2 py-1`}
                    type="submit"
                >
                    go
                </button>
            </form>
        </div>
    );
}
