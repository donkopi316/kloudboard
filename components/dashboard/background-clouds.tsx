"use client";

import { useEffect, useState } from "react";

export function BackgroundClouds() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none">
      <div 
        className="absolute -top-[10%] -right-[5%] w-[500px] h-[500px] rounded-full bg-blue-500/5 blur-3xl opacity-60"
        style={{ transform: 'translate3d(0,0,0)' }} 
      />
      
      <div 
        className="absolute -bottom-[10%] -left-[10%] w-[600px] h-[600px] rounded-full bg-indigo-500/3 blur-3xl opacity-40"
        style={{ transform: 'translate3d(0,0,0)' }}
      />

      <svg
        className="absolute top-20 right-10 w-64 h-32 opacity-[0.03] text-primary"
        viewBox="0 0 24 24"
        fill="currentColor"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path d="M17.5,19c-3.037,0-5.5-2.463-5.5-5.5c0-0.103,0.003-0.205,0.009-0.306C11.581,13.066,11.052,13,10.5,13 c-2.485,0-4.5,2.015-4.5,4.5c0,0.154,0.008,0.306,0.023,0.456C3.946,18.277,2.5,20,2.5,22h15c2.485,0,4.5-2.015,4.5-4.5 S19.985,13,17.5,13c-0.165,0-0.327,0.009-0.487,0.027C16.912,9.273,13.463,6.5,9.5,6.5c-0.168,0-0.333,0.005-0.497,0.015 C8.552,2.833,5.297,0,1.5,0v1.5c3.037,0,5.5,2.463,5.5,5.5c0,0.103-0.003,0.205-0.009,0.306C7.419,7.434,7.948,7.5,8.5,7.5 c2.485,0,4.5,2.015,4.5,4.5c0,0.154-0.008,0.306-0.023,0.456C15.054,12.223,16.5,10.5,16.5,8.5h1.5 c0,3.966-3.255,7.167-7.503,6.985C10.952,15.978,11.5,16.667,11.5,17.5c0,3.314,2.686,6,6,6s6-2.686,6-6S20.814,11.5,17.5,11.5 c-0.552,0-1.08,0.08-1.578,0.226C16.333,11.626,16.737,11.5,17.15,11.5c3.59,0,6.5,2.91,6.5,6.5S20.65,19,17.5,19z" />
        <path d="M17 19C20.3137 19 23 16.3137 23 13C23 9.92454 20.7117 7.38504 17.7502 7.05502C17.3977 3.08911 14.0808 0 10 0C5.6145 0 2.05218 3.3578 1.54951 7.63813C0.640668 8.28784 0 9.38902 0 10.5C0 12.433 1.567 14 3.5 14H3.55012C3.75007 16.815 6.10599 19 9 19H17Z" />
      </svg>
    </div>
  );
}
