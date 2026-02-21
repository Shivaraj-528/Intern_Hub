import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

/**
 * GET /api/applications
 * Return the calling student's own applications (with internship title).
 *
 * POST /api/applications
 * Submit an application — student only, no duplicate check enforced server-side.
 */

export async function GET(req: NextRequest) {
    const { user, error } = await requireRole(req, 'student')
    if (!user) return error

    const supabase = createServerClient()

    const { data, error: dbError } = await supabase
        .from('applications')
        .select('*, internships(title, location, stipend, duration)')
        .eq('student_id', user.id)
        .order('applied_at', { ascending: false })

    if (dbError) return res.serverError(dbError.message)

    return res.ok(data)
}

export async function POST(req: NextRequest) {
    const { user, error } = await requireRole(req, 'student')
    if (!user) return error

    let body: Record<string, unknown>
    try {
        body = await req.json()
    } catch {
        return res.badRequest('Invalid JSON body.')
    }

    const { internship_id, cover_letter, portfolio_link, resume_url } = body

    if (!internship_id || typeof internship_id !== 'string') {
        return res.badRequest('internship_id is required.')
    }

    if (!cover_letter || typeof cover_letter !== 'string' || cover_letter.trim().length < 20) {
        return res.badRequest('Cover letter is required and must be at least 20 characters.')
    }

    const supabase = createServerClient()

    // ── Verify the internship exists and is open ──────────────────────────────
    const { data: internship } = await supabase
        .from('internships')
        .select('id, status')
        .eq('id', internship_id)
        .single()

    if (!internship) return res.notFound('Internship not found.')
    if (internship.status !== 'open') {
        return res.badRequest('This internship is no longer accepting applications.')
    }

    // ── Check for duplicate application ──────────────────────────────────────
    const { data: existing } = await supabase
        .from('applications')
        .select('id')
        .eq('internship_id', internship_id)
        .eq('student_id', user.id)
        .limit(1)
        .maybeSingle()

    if (existing) {
        return res.conflict('You have already applied to this internship.')
    }

    // ── Insert ────────────────────────────────────────────────────────────────
    const { data, error: dbError } = await supabase
        .from('applications')
        .insert([{
            internship_id,
            student_id: user.id,
            cover_letter: cover_letter.trim(),
            portfolio_link: portfolio_link ? (portfolio_link as string).trim() : null,
            resume_url: resume_url ? (resume_url as string).trim() : null,
            status: 'applied',
        }])
        .select()
        .single()

    if (dbError) return res.serverError(dbError.message)

    return res.created(data)
}
