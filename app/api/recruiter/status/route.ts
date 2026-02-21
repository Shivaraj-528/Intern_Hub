import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

/**
 * GET /api/recruiter/status
 *
 * Returns the current verification status of the logged-in recruiter.
 * Recruiter can call this to know if admin has approved or rejected them.
 *
 * Response shape:
 * {
 *   is_verified: boolean,
 *   status: "approved" | "pending" | "rejected",
 *   status_label: string,       ← human-readable
 *   can_post_internships: boolean,
 *   company_name: string,
 *   recruiter_name: string,
 *   created_at: string,
 * }
 */

export async function GET(req: NextRequest) {
    const { user, error } = await requireRole(req, 'recruiter')
    if (!user) return error

    const supabase = createServerClient()

    const { data: profile, error: dbError } = await supabase
        .from('recruiter_profiles')
        .select('id, recruiter_name, company_name, is_verified, created_at, updated_at')
        .eq('id', user.id)
        .maybeSingle()

    if (dbError) return res.serverError(dbError.message)

    if (!profile) {
        return res.notFound('Recruiter profile not found. Please complete your profile first at /complete-profile.')
    }

    // Derive a clear status string from the boolean
    // is_verified = true  → "approved"
    // is_verified = false → could be "pending" (never reviewed) or "rejected"
    // We treat false as "pending_or_rejected" since the DB only stores a boolean
    const status = profile.is_verified ? 'approved' : 'pending_or_rejected'
    const statusLabel = profile.is_verified
        ? '✅ Approved — You can post internships.'
        : '⏳ Pending / Rejected — Admin has not approved your account yet. You cannot post internships until approved.'

    return res.ok({
        recruiter_name: profile.recruiter_name,
        company_name: profile.company_name,
        is_verified: profile.is_verified,
        status,
        status_label: statusLabel,
        can_post_internships: profile.is_verified,
        profile_created_at: profile.created_at,
        last_updated_at: profile.updated_at,
    })
}
