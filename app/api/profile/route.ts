import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireAuth, res } from '@/lib/api-auth'

/**
 * GET /api/profile
 * Returns the authenticated user's full profile (student or recruiter).
 *
 * PATCH /api/profile
 * Update the authenticated user's profile fields.
 */

export async function GET(req: NextRequest) {
    const { user, error } = await requireAuth(req)
    if (!user) return error

    const supabase = createServerClient()

    // Fetch base user record
    const { data: userData, error: userErr } = await supabase
        .from('users')
        .select('id, name, email, role, account_status, created_at')
        .eq('id', user.id)
        .single()

    if (userErr || !userData) return res.notFound('User not found.')

    // Fetch role-specific profile
    if (user.role === 'student') {
        const { data: profile } = await supabase
            .from('student_profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle()

        return res.ok({ ...userData, profile: profile ?? null })
    }

    if (user.role === 'recruiter') {
        const { data: profile } = await supabase
            .from('recruiter_profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle()

        return res.ok({ ...userData, profile: profile ?? null })
    }

    // Admin — no extra profile table
    return res.ok({ ...userData, profile: null })
}

export async function PATCH(req: NextRequest) {
    const { user, error } = await requireAuth(req)
    if (!user) return error

    let body: Record<string, unknown>
    try {
        body = await req.json()
    } catch {
        return res.badRequest('Invalid JSON body.')
    }

    const supabase = createServerClient()

    if (user.role === 'student') {
        const allowed = [
            'full_name', 'bio', 'university', 'degree', 'branch',
            'graduation_year', 'skills', 'linkedin_url', 'github_url', 'resume_url',
        ]
        const updates: Record<string, unknown> = {}
        for (const key of allowed) {
            if (key in body) updates[key] = body[key]
        }

        if (Object.keys(updates).length === 0) {
            return res.badRequest('No valid fields provided.')
        }

        updates.updated_at = new Date().toISOString()

        const { data, error: dbError } = await supabase
            .from('student_profiles')
            .update(updates)
            .eq('id', user.id)
            .select()
            .single()

        if (dbError) return res.serverError(dbError.message)
        return res.ok(data)
    }

    if (user.role === 'recruiter') {
        const allowed = [
            'recruiter_name', 'company_name', 'company_website',
            'company_description', 'company_logo_url',
        ]
        const updates: Record<string, unknown> = {}
        for (const key of allowed) {
            if (key in body) updates[key] = body[key]
        }

        if (Object.keys(updates).length === 0) {
            return res.badRequest('No valid fields provided.')
        }

        updates.updated_at = new Date().toISOString()

        const { data, error: dbError } = await supabase
            .from('recruiter_profiles')
            .update(updates)
            .eq('id', user.id)
            .select()
            .single()

        if (dbError) return res.serverError(dbError.message)
        return res.ok(data)
    }

    return res.forbidden('Profile updates are not supported for this role.')
}
