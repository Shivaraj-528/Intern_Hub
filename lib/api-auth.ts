import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from './supabase-server'
import type { UserRole } from './supabase'

// ─── Authenticated user shape ─────────────────────────────────────────────────

export interface AuthUser {
    id: string
    role: UserRole
    account_status: string
}

// ─── Extract & validate JWT from "Authorization: Bearer <token>" ──────────────

export async function getAuthUser(req: NextRequest): Promise<AuthUser | null> {
    const authHeader = req.headers.get('authorization')
    const token = authHeader?.replace('Bearer ', '').trim()
    if (!token) return null

    const supabase = createServerClient()

    // Verify the JWT with Supabase (works even without service role key)
    const {
        data: { user },
        error,
    } = await supabase.auth.getUser(token)

    if (error || !user) return null

    // Get the role & account status from our public.users table
    const { data: userData } = await supabase
        .from('users')
        .select('role, account_status')
        .eq('id', user.id)
        .limit(1)
        .maybeSingle()

    if (!userData) return null

    return {
        id: user.id,
        role: userData.role as UserRole,
        account_status: userData.account_status,
    }
}

// ─── Standard JSON response helpers ──────────────────────────────────────────

export const res = {
    ok: <T>(data: T, status = 200) =>
        NextResponse.json(data, { status }),

    created: <T>(data: T) =>
        NextResponse.json(data, { status: 201 }),

    badRequest: (message: string) =>
        NextResponse.json({ error: message }, { status: 400 }),

    unauthorized: (message = 'Unauthorized — please log in.') =>
        NextResponse.json({ error: message }, { status: 401 }),

    forbidden: (message = 'Forbidden — you do not have permission.') =>
        NextResponse.json({ error: message }, { status: 403 }),

    notFound: (message = 'Resource not found.') =>
        NextResponse.json({ error: message }, { status: 404 }),

    conflict: (message: string) =>
        NextResponse.json({ error: message }, { status: 409 }),

    serverError: (message = 'Internal server error.') =>
        NextResponse.json({ error: message }, { status: 500 }),
}

// ─── Guard helpers ────────────────────────────────────────────────────────────

/** Require a valid session; returns the user or a 401 response. */
export async function requireAuth(req: NextRequest) {
    const user = await getAuthUser(req)
    if (!user) return { user: null, error: res.unauthorized() }
    if (user.account_status === 'suspended')
        return { user: null, error: res.forbidden('Your account has been suspended.') }
    return { user, error: null }
}

/** Require a specific role; returns the user or a 403 response. */
export async function requireRole(req: NextRequest, ...roles: UserRole[]) {
    const { user, error } = await requireAuth(req)
    if (!user) return { user: null, error }
    if (!roles.includes(user.role))
        return { user: null, error: res.forbidden(`This endpoint requires role: ${roles.join(' or ')}.`) }
    return { user, error: null }
}
