"use client";

import { cn } from "@/lib/utils";

interface CloudDecorationProps {
    size?: "small" | "medium" | "large";
    opacity?: number;
    position?: {
        top?: string;
        bottom?: string;
        left?: string;
        right?: string;
    };
    className?: string;
    animate?: boolean;
    variant?: "fluffy" | "simple" | "wispy";
    style?: React.CSSProperties;
}

export function CloudDecoration({
    size = "medium",
    opacity = 0.15,
    position = {},
    className,
    animate = true,
    variant = "fluffy",
    style,
}: CloudDecorationProps) {
    const sizeMap = {
        small: "w-80 h-48",
        medium: "w-[36rem] h-[22rem]",
        large: "w-[56rem] h-[32rem]",
    };

    const positionStyles = {
        top: position.top,
        bottom: position.bottom,
        left: position.left,
        right: position.right,
    };

    const cloudVariants = {
        fluffy: (
            <svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
            </svg>
        ),
        simple: (
            <svg viewBox="0 0 240 140" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M30 90c0-14 11-25 25-25 3 0 6 0 9 1 7-14 22-24 40-24 17 0 32 9 40 24 3-1 6-1 9-1 14 0 25 11 25 25s-11 25-25 25H55c-14 0-25-11-25-25z" />
            </svg>
        ),
        wispy: (
            <svg viewBox="0 0 240 140" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M29 88c0-16 13-29 29-29 4 0 8 .5 12 1.6C78 41 97 30 119 30c22 0 41 11 49 30 3.8-1 7.8-1.6 12-1.6 16 0 29 13 29 29s-13 29-29 29H58c-16 0-29-13-29-29z" />
            </svg>
        ),
    };

    const cloudPath = cloudVariants[variant];

    return (
        <div
            className={cn(
                "absolute pointer-events-none select-none",
                sizeMap[size],
                animate && "cloud-float",
                className
            )}
            style={{
                ...positionStyles,
                opacity,
                ...style,
            }}
        >
            {cloudPath}
        </div>
    );
}

export function CloudBackground({
    className,
    opacity = 0.03,
}: {
    className?: string;
    opacity?: number;
}) {
    return (
        <div
            className={cn("absolute inset-0 pointer-events-none select-none overflow-hidden", className)}
            style={{ opacity }}
        >
            <CloudDecoration
                size="large"
                position={{ top: "10%", left: "5%" }}
                variant="fluffy"
                opacity={1}
            />
            <CloudDecoration
                size="medium"
                position={{ top: "30%", right: "10%" }}
                variant="simple"
                opacity={0.8}
            />
            <CloudDecoration
                size="small"
                position={{ bottom: "20%", left: "15%" }}
                variant="wispy"
                opacity={0.6}
            />
            <CloudDecoration
                size="medium"
                position={{ bottom: "10%", right: "20%" }}
                variant="fluffy"
                opacity={0.7}
            />
        </div>
    );
}
