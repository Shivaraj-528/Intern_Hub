import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

interface Params {
    params: Promise<{ id: string }>
}

const VALID_STATUSES = ['applied', 'shortlisted', 'rejected', 'accepted'] as const
type AppStatus = (typeof VALID_STATUSES)[number]

/**
 * PATCH /api/applications/[id]
 * Update the status of an application.
 *
 * Authorization rules:
 *   - Recruiter: can update status only if they own the internship
 *   - Student: cannot
 *   - Admin: can update any status
 */

export async function PATCH(req: NextRequest, { params }: Params) {
    const { user, error } = await requireRole(req, 'recruiter', 'admin')
    if (!user) return error

    const { id } = await params

    let body: Record<string, unknown>
    try {
        body = await req.json()
    } catch {
        return res.badRequest('Invalid JSON body.')
    }

    const { status } = body

    if (!status || !VALID_STATUSES.includes(status as AppStatus)) {
        return res.badRequest(`status must be one of: ${VALID_STATUSES.join(', ')}.`)
    }

    const supabase = createServerClient()

    // ── Fetch the application to validate ownership ───────────────────────────
    const { data: application } = await supabase
        .from('applications')
        .select('id, internship_id, internships(recruiter_id)')
        .eq('id', id)
        .single()

    if (!application) return res.notFound('Application not found.')

    // Recruiters can only update applications belonging to their own internships
    if (user.role === 'recruiter') {
        const internship = (application.internships as unknown) as { recruiter_id: string } | null
        if (!internship || internship.recruiter_id !== user.id) {
            return res.forbidden('You can only update applications for your own internships.')
        }
    }

    const { data, error: dbError } = await supabase
        .from('applications')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single()

    if (dbError) return res.serverError(dbError.message)

    return res.ok(data)
}
