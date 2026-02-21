import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

interface Params {
    params: Promise<{ id: string }>
}

/**
 * GET /api/internships/[id]
 * Get a single internship — any authenticated user.
 *
 * PATCH /api/internships/[id]
 * Update internship status/fields — recruiter who owns it only.
 *
 * DELETE /api/internships/[id]
 * Delete an internship — recruiter who owns it only.
 */

export async function GET(req: NextRequest, { params }: Params) {
    const { user, error } = await requireRole(req, 'student', 'recruiter', 'admin')
    if (!user) return error

    const { id } = await params
    const supabase = createServerClient()

    const { data, error: dbError } = await supabase
        .from('internships')
        .select('*')
        .eq('id', id)
        .single()

    if (dbError || !data) return res.notFound('Internship not found.')

    return res.ok(data)
}

export async function PATCH(req: NextRequest, { params }: Params) {
    const { user, error } = await requireRole(req, 'recruiter')
    if (!user) return error

    const { id } = await params
    const supabase = createServerClient()

    // ── Verify ownership ──────────────────────────────────────────────────────
    const { data: existing } = await supabase
        .from('internships')
        .select('recruiter_id')
        .eq('id', id)
        .single()

    if (!existing) return res.notFound('Internship not found.')
    if (existing.recruiter_id !== user.id) {
        return res.forbidden('You can only update your own internships.')
    }

    let body: Record<string, unknown>
    try {
        body = await req.json()
    } catch {
        return res.badRequest('Invalid JSON body.')
    }

    // Only allow safe fields to be updated
    const allowedFields = ['title', 'description', 'duration', 'eligibility', 'stipend', 'location', 'skills_required', 'deadline', 'status']
    const updates: Record<string, unknown> = {}

    for (const field of allowedFields) {
        if (field in body) {
            updates[field] = body[field]
        }
    }

    if (Object.keys(updates).length === 0) {
        return res.badRequest('No valid fields to update.')
    }

    // Validate status if being updated
    if (updates.status && !['open', 'closed'].includes(updates.status as string)) {
        return res.badRequest('Status must be "open" or "closed".')
    }

    const { data, error: dbError } = await supabase
        .from('internships')
        .update(updates)
        .eq('id', id)
        .select()
        .single()

    if (dbError) return res.serverError(dbError.message)

    return res.ok(data)
}

export async function DELETE(req: NextRequest, { params }: Params) {
    const { user, error } = await requireRole(req, 'recruiter')
    if (!user) return error

    const { id } = await params
    const supabase = createServerClient()

    // ── Verify ownership ──────────────────────────────────────────────────────
    const { data: existing } = await supabase
        .from('internships')
        .select('recruiter_id')
        .eq('id', id)
        .single()

    if (!existing) return res.notFound('Internship not found.')
    if (existing.recruiter_id !== user.id) {
        return res.forbidden('You can only delete your own internships.')
    }

    const { error: dbError } = await supabase
        .from('internships')
        .delete()
        .eq('id', id)

    if (dbError) return res.serverError(dbError.message)

    return res.ok({ message: 'Internship deleted successfully.' })
}
