import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { res } from '@/lib/api-auth'

/**
 * GET /api/admin/setup
 * Returns usage instructions — this endpoint only accepts POST.
 */
export async function GET() {
    return NextResponse.json({
        endpoint: 'POST /api/admin/setup',
        description: 'Promotes a user to admin role. Requires the setup secret from .env.local.',
        body: {
            email: 'string  — email of the account to promote',
            secret: 'string  — value of ADMIN_SETUP_SECRET in .env.local',
        },
        example_curl: `curl -X POST http://localhost:3000/api/admin/setup -H "Content-Type: application/json" -d '{"email":"your@email.com","secret":"internship-admin-setup-2026"}'`,
        note: 'Visit http://localhost:3000/admin/setup for a form-based UI instead.',
    })
}

/**
 * POST /api/admin/setup
 *
 * One-time endpoint to promote a user to admin role.
 * Protected by ADMIN_SETUP_SECRET in your .env.local
 *
 * Add to .env.local:
 *   ADMIN_SETUP_SECRET=some-long-random-secret-string
 *
 * Usage:
 *   curl -X POST http://localhost:3000/api/admin/setup \
 *     -H "Content-Type: application/json" \
 *     -d '{"email": "your@email.com", "secret": "your-secret"}'
 *
 * IMPORTANT: Remove or disable this route after setting up your admin account.
 */

export async function POST(req: NextRequest) {
    let body: Record<string, unknown>
    try {
        body = await req.json()
    } catch {
        return res.badRequest('Invalid JSON body.')
    }

    const { email, secret } = body

    // ── Verify the setup secret ───────────────────────────────────────────────
    const setupSecret = process.env.ADMIN_SETUP_SECRET
    if (!setupSecret) {
        return res.serverError('ADMIN_SETUP_SECRET is not configured in .env.local')
    }

    if (!secret || secret !== setupSecret) {
        return res.forbidden('Invalid setup secret.')
    }

    if (!email || typeof email !== 'string') {
        return res.badRequest('email is required.')
    }

    const supabase = createServerClient()

    // ── Find the user by email ────────────────────────────────────────────────
    const { data: user, error: findError } = await supabase
        .from('users')
        .select('id, email, role')
        .eq('email', email.trim().toLowerCase())
        .limit(1)
        .maybeSingle()

    if (findError) return res.serverError(findError.message)
    if (!user) return res.notFound(`No user found with email: ${email}`)

    if (user.role === 'admin') {
        return res.ok({ message: `${email} is already an admin.`, user })
    }

    // ── Update role to admin ──────────────────────────────────────────────────
    const { data: updated, error: updateError } = await supabase
        .from('users')
        .update({ role: 'admin' })
        .eq('id', user.id)
        .select('id, email, role')
        .single()

    if (updateError) {
        // If update failed due to constraint/enum, give a clear message
        if (updateError.message.includes('invalid input value') || updateError.message.includes('violates check constraint')) {
            return res.serverError(
                `Database constraint prevents setting role to "admin". ` +
                `Please run this SQL in Supabase SQL Editor first:\n` +
                `ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'admin';\n` +
                `OR: ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check; ` +
                `ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('student', 'recruiter', 'admin'));`
            )
        }
        return res.serverError(updateError.message)
    }

    return res.ok({
        message: `✅ Successfully promoted ${email} to admin.`,
        user: updated,
    })
}
