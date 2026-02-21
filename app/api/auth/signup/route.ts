import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'

const ALLOWED_ROLES = ['student', 'recruiter'] as const
type AllowedRole = (typeof ALLOWED_ROLES)[number]

function isAllowedRole(role: unknown): role is AllowedRole {
    return typeof role === 'string' && ALLOWED_ROLES.includes(role as AllowedRole)
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json()
        const { name, email, password, role } = body

        // ── Server-side input validation ────────────────────────────────────
        if (!name?.trim() || !email?.trim() || !password?.trim()) {
            return NextResponse.json(
                { error: 'All fields are required.' },
                { status: 400 }
            )
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!emailRegex.test(email.trim())) {
            return NextResponse.json(
                { error: 'Please enter a valid email address.' },
                { status: 400 }
            )
        }

        if (password.length < 6) {
            return NextResponse.json(
                { error: 'Password must be at least 6 characters.' },
                { status: 400 }
            )
        }

        // ── Role whitelist (prevents client-side privilege escalation) ───────
        if (!isAllowedRole(role)) {
            return NextResponse.json(
                { error: 'Invalid role. Must be "student" or "recruiter".' },
                { status: 400 }
            )
        }

        const supabase = createServerClient()

        // ── Create auth user ─────────────────────────────────────────────────
        const { data: authData, error: authError } = await supabase.auth.signUp({
            email: email.trim(),
            password,
        })

        if (authError) {
            return NextResponse.json({ error: authError.message }, { status: 400 })
        }

        if (!authData.user) {
            return NextResponse.json(
                { error: 'Signup failed. Please try again.' },
                { status: 500 }
            )
        }

        // ── Insert into public.users (server-side — role assignment is trusted) ─
        const { error: insertError } = await supabase.from('users').insert([
            {
                id: authData.user.id,
                name: name.trim(),
                email: email.trim(),
                role, // validated above — safe to write
            },
        ])

        if (insertError) {
            // Roll back the auth record so no orphan accounts linger
            try {
                await supabase.auth.admin.deleteUser(authData.user.id)
            } catch {
                // deleteUser requires service role key; log if it fails
                console.error(
                    '[signup] Rollback failed — add SUPABASE_SERVICE_ROLE_KEY to .env.local'
                )
            }
            return NextResponse.json({ error: insertError.message }, { status: 500 })
        }

        return NextResponse.json({ success: true, userId: authData.user.id })
    } catch (err: unknown) {
        console.error('[signup] Unexpected error:', err)
        return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
    }
}
