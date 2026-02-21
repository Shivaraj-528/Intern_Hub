import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

/**
 * GET /api/internships
 * List all open internships — any authenticated user.
 *
 * POST /api/internships
 * Create a new internship — recruiter only, MUST be verified.
 */

export async function GET(req: NextRequest) {
    const { user, error } = await requireRole(req, 'student', 'recruiter', 'admin')
    if (!user) return error

    const supabase = createServerClient()

    const { data, error: dbError } = await supabase
        .from('internships')
        .select('*')
        .eq('status', 'open')
        .order('created_at', { ascending: false })

    if (dbError) return res.serverError(dbError.message)

    return res.ok(data)
}

export async function POST(req: NextRequest) {
    // Only recruiters can create internships
    const { user, error } = await requireRole(req, 'recruiter')
    if (!user) return error

    const supabase = createServerClient()

    // ── Enforce verified status server-side ───────────────────────────────────
    const { data: profile } = await supabase
        .from('recruiter_profiles')
        .select('is_verified')
        .eq('id', user.id)
        .limit(1)
        .maybeSingle()

    if (!profile) {
        return res.forbidden('No recruiter profile found. Please complete your profile first.')
    }

    if (!profile.is_verified) {
        return res.forbidden('Your recruiter account has not been verified by an admin yet.')
    }

    // ── Parse and validate body ───────────────────────────────────────────────
    let body: Record<string, unknown>
    try {
        body = await req.json()
    } catch {
        return res.badRequest('Invalid JSON body.')
    }

    const { title, description, duration, eligibility, stipend, location, skills_required, deadline } = body

    if (!title || !description || !duration || !eligibility) {
        return res.badRequest('title, description, duration, and eligibility are required.')
    }

    if (typeof title !== 'string' || title.trim().length < 3) {
        return res.badRequest('Title must be at least 3 characters.')
    }

    if (typeof description !== 'string' || description.trim().length < 10) {
        return res.badRequest('Description must be at least 10 characters.')
    }

    // ── Insert ────────────────────────────────────────────────────────────────
    const { data, error: dbError } = await supabase
        .from('internships')
        .insert([{
            title: (title as string).trim(),
            description: (description as string).trim(),
            duration: (duration as string).trim(),
            eligibility: (eligibility as string).trim(),
            stipend: stipend ? (stipend as string).trim() : null,
            location: location ? (location as string).trim() : null,
            skills_required: Array.isArray(skills_required) ? skills_required : null,
            deadline: deadline ?? null,
            recruiter_id: user.id,
            status: 'open',
        }])
        .select()
        .single()

    if (dbError) return res.serverError(dbError.message)

    return res.created(data)
}
