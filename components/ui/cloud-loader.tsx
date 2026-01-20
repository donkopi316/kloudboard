import React from "react";
import Image from "next/image";

export function CloudLoader({ className }: { className?: string }) {
    return (
        <div className={`flex items-center justify-center ${className}`}>
            <div className="relative animate-pulse">
                <Image
                    src="/logo.png"
                    alt="Loading..."
                    width={192}
                    height={192}
                    className="opacity-30 grayscale-[50%]"
                    priority
                />
            </div>
        </div>
    );
}
