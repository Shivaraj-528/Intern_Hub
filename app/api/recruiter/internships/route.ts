import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

/**
 * GET /api/recruiter/internships
 * Returns all internships posted by the authenticated recruiter,
 * along with the count of applicants for each.
 */

export async function GET(req: NextRequest) {
    const { user, error } = await requireRole(req, 'recruiter')
    if (!user) return error

    const supabase = createServerClient()

    const { data, error: dbError } = await supabase
        .from('internships')
        .select('*, applications(count)')
        .eq('recruiter_id', user.id)
        .order('created_at', { ascending: false })

    if (dbError) return res.serverError(dbError.message)

    // Flatten applicant count into the response
    const enriched = (data ?? []).map((internship) => ({
        ...internship,
        applicant_count: (internship.applications as { count: number }[])?.[0]?.count ?? 0,
        applications: undefined, // remove the raw nested array
    }))

    return res.ok(enriched)
}
