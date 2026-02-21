import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

interface Params {
    params: Promise<{ id: string }>
}

/**
 * PATCH /api/admin/recruiters/[id]
 * Approve or reject a recruiter — admin only.
 *
 * Body: { is_verified: boolean }
 *
 * Also supports suspending a recruiter from the platform:
 * Body: { suspend: boolean }
 */

export async function PATCH(req: NextRequest, { params }: Params) {
    const { user, error } = await requireRole(req, 'admin')
    if (!user) return error

    const { id } = await params

    let body: Record<string, unknown>
    try {
        body = await req.json()
    } catch {
        return res.badRequest('Invalid JSON body.')
    }

    const { is_verified, suspend } = body

    if (is_verified === undefined && suspend === undefined) {
        return res.badRequest('Provide is_verified (boolean) or suspend (boolean).')
    }

    const supabase = createServerClient()

    // ── Verify the recruiter profile exists ───────────────────────────────────
    const { data: profile } = await supabase
        .from('recruiter_profiles')
        .select('id')
        .eq('id', id)
        .single()

    if (!profile) return res.notFound('Recruiter profile not found.')

    const results: Record<string, unknown> = {}

    // ── Update is_verified in recruiter_profiles ──────────────────────────────
    if (is_verified !== undefined) {
        if (typeof is_verified !== 'boolean') {
            return res.badRequest('is_verified must be a boolean.')
        }

        const { data, error: dbError } = await supabase
            .from('recruiter_profiles')
            .update({ is_verified, updated_at: new Date().toISOString() })
            .eq('id', id)
            .select('id, company_name, is_verified')
            .single()

        if (dbError) return res.serverError(dbError.message)
        results.profile = data
    }

    // ── Update account_status in users (suspend/unsuspend) ───────────────────
    if (suspend !== undefined) {
        if (typeof suspend !== 'boolean') {
            return res.badRequest('suspend must be a boolean.')
        }

        const newStatus = suspend ? 'suspended' : 'active'

        const { data, error: dbError } = await supabase
            .from('users')
            .update({ account_status: newStatus })
            .eq('id', id)
            .select('id, email, account_status')
            .single()

        if (dbError) return res.serverError(dbError.message)
        results.user = data
    }

    return res.ok({
        message: 'Recruiter updated successfully.',
        ...results,
    })
}
