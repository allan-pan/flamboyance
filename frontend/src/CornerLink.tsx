import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { linkClass } from "./styles";

interface CornerLinkProps {
    to: "/" | "/login" | "/register" | "/me" | "/acb";
    side: "left" | "right";
    children: ReactNode;
}

export function CornerLink({ to, side, children }: CornerLinkProps) {
    return (
        <Link
            to={to}
            className={`${linkClass} absolute top-0 p-5 ${side === "left" ? "left-0" : "right-0"}`}
        >
            {children}
        </Link>
    );
}
