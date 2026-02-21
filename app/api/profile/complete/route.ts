import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireAuth, res } from '@/lib/api-auth'

/**
 * POST /api/profile/complete
 * Submit the initial profile for a newly signed-up user.
 *
 * - Student: inserts a row into student_profiles
 * - Recruiter: inserts a row into recruiter_profiles
 *
 * Guards:
 *   - User must be authenticated
 *   - Profile must not already exist (idempotency check)
 */

export async function POST(req: NextRequest) {
    const { user, error } = await requireAuth(req)
    if (!user) return error

    let body: Record<string, unknown>
    try {
        body = await req.json()
    } catch {
        return res.badRequest('Invalid JSON body.')
    }

    const supabase = createServerClient()

    // ── STUDENT ───────────────────────────────────────────────────────────────
    if (user.role === 'student') {
        const { full_name, university, degree, branch, graduation_year, skills, bio, linkedin_url, github_url, resume_url } = body

        if (!full_name || typeof full_name !== 'string' || full_name.trim().length < 2) {
            return res.badRequest('full_name is required (min 2 characters).')
        }
        if (!university || typeof university !== 'string' || university.trim().length < 2) {
            return res.badRequest('university is required.')
        }
        if (!degree || typeof degree !== 'string' || degree.trim().length < 2) {
            return res.badRequest('degree is required.')
        }

        // Check if profile already exists
        const { data: existing } = await supabase
            .from('student_profiles')
            .select('id')
            .eq('id', user.id)
            .maybeSingle()

        if (existing) {
            return res.conflict('Student profile already exists. Use PATCH /api/profile to update it.')
        }

        // Parse skills — accept array or comma-separated string
        let skillsArray: string[] | null = null
        if (Array.isArray(skills)) {
            skillsArray = skills.filter((s) => typeof s === 'string' && s.trim()).map((s) => (s as string).trim())
        } else if (typeof skills === 'string' && skills.trim()) {
            skillsArray = skills.split(',').map((s) => s.trim()).filter((s) => s.length > 0)
        }

        const { data, error: dbError } = await supabase
            .from('student_profiles')
            .insert([{
                id: user.id,
                full_name: (full_name as string).trim(),
                university: (university as string).trim(),
                degree: (degree as string).trim(),
                branch: branch ? (branch as string).trim() : null,
                graduation_year: graduation_year ? Number(graduation_year) : null,
                skills: skillsArray,
                bio: bio ? (bio as string).trim() : null,
                linkedin_url: linkedin_url ? (linkedin_url as string).trim() : null,
                github_url: github_url ? (github_url as string).trim() : null,
                resume_url: resume_url ? (resume_url as string).trim() : null,
                profile_completed: true,
            }])
            .select()
            .single()

        if (dbError) return res.serverError(dbError.message)
        return res.created(data)
    }

    // ── RECRUITER ─────────────────────────────────────────────────────────────
    if (user.role === 'recruiter') {
        const { recruiter_name, company_name, company_website, company_description } = body

        if (!recruiter_name || typeof recruiter_name !== 'string' || recruiter_name.trim().length < 2) {
            return res.badRequest('recruiter_name is required (min 2 characters).')
        }
        if (!company_name || typeof company_name !== 'string' || company_name.trim().length < 2) {
            return res.badRequest('company_name is required.')
        }

        // Check if profile already exists
        const { data: existing } = await supabase
            .from('recruiter_profiles')
            .select('id')
            .eq('id', user.id)
            .maybeSingle()

        if (existing) {
            return res.conflict('Recruiter profile already exists. Use PATCH /api/profile to update it.')
        }

        const { data, error: dbError } = await supabase
            .from('recruiter_profiles')
            .insert([{
                id: user.id,
                recruiter_name: (recruiter_name as string).trim(),
                company_name: (company_name as string).trim(),
                company_website: company_website ? (company_website as string).trim() : null,
                company_description: company_description ? (company_description as string).trim() : null,
                is_verified: false, // always false on creation — admin must verify
            }])
            .select()
            .single()

        if (dbError) return res.serverError(dbError.message)
        return res.created(data)
    }

    return res.forbidden('Profile completion is not required for this role.')
}
