import type { NextRequest } from 'next/server';
export function termsCookie(secure: boolean): string;
export function registrationEdition(): {version: string; key: string} | null;
export function acceptedEdition(request: NextRequest, secure: boolean): string | null;
