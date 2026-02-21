import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

interface Params {
    params: Promise<{ id: string }>
}

/**
 * GET /api/recruiter/internships/[id]/applicants
 * Returns all applications (with student profiles) for a specific internship.
 *
 * Authorization: The internship must belong to the authenticated recruiter.
 *
 * NOTE: We use a TWO-STEP query instead of a PostgREST join because there is
 * no direct FK from applications.student_id → student_profiles.id in the DB.
 * Step 1 → fetch applications for the internship
 * Step 2 → fetch student_profiles by id IN (all student_ids from step 1)
 * Then merge in memory.
 */

export async function GET(req: NextRequest, { params }: Params) {
    const { user, error } = await requireRole(req, 'recruiter')
    if (!user) return error

    const { id } = await params
    const supabase = createServerClient()

    // ── Verify ownership of the internship ────────────────────────────────────
    const { data: internship } = await supabase
        .from('internships')
        .select('id, title, recruiter_id')
        .eq('id', id)
        .single()

    if (!internship) return res.notFound('Internship not found.')

    if (internship.recruiter_id !== user.id) {
        return res.forbidden('You can only view applicants for your own internships.')
    }

    // ── Step 1: Fetch all applications for this internship ────────────────────
    const { data: applications, error: appError } = await supabase
        .from('applications')
        .select('id, student_id, cover_letter, portfolio_link, resume_url, status, applied_at, updated_at')
        .eq('internship_id', id)
        .order('applied_at', { ascending: false })

    if (appError) return res.serverError(appError.message)
    if (!applications || applications.length === 0) {
        return res.ok({ internship_title: internship.title, total: 0, applications: [] })
    }

    // ── Step 2: Fetch student profiles for all applicant IDs ──────────────────
    const studentIds = applications.map((a) => a.student_id)

    const { data: profiles, error: profileError } = await supabase
        .from('student_profiles')
        .select('id, full_name, university, degree, branch, graduation_year, skills, bio, linkedin_url, github_url, resume_url')
        .in('id', studentIds)

    if (profileError) return res.serverError(profileError.message)

    // Build a lookup map: student_id → profile
    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]))

    // ── Step 3: Merge applications + profiles ─────────────────────────────────
    const enriched = applications.map((app) => {
        const profile = profileMap.get(app.student_id) ?? null
        return {
            id: app.id,
            cover_letter: app.cover_letter,
            portfolio_link: app.portfolio_link,
            resume_url: app.resume_url ?? profile?.resume_url ?? null,
            status: app.status,
            applied_at: app.applied_at,
            updated_at: app.updated_at,
            student: {
                full_name: profile?.full_name ?? 'Unknown Student',
                university: profile?.university ?? null,
                degree: profile?.degree ?? null,
                branch: profile?.branch ?? null,
                graduation_year: profile?.graduation_year ?? null,
                skills: profile?.skills ?? [],
                bio: profile?.bio ?? null,
                linkedin_url: profile?.linkedin_url ?? null,
                github_url: profile?.github_url ?? null,
                resume_url: profile?.resume_url ?? null,
            },
        }
    })

    return res.ok({
        internship_title: internship.title,
        total: enriched.length,
        applications: enriched,
    })
}
