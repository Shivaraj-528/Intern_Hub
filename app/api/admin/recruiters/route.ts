import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

/**
 * GET /api/admin/recruiters
 * Returns all recruiter profiles with:
 *  - Full profile fields (for admin to evaluate)
 *  - approval_criteria: per-field checklist
 *  - profile_score: 0–100 completeness %
 *  - internships_posted: count of internships posted by this recruiter
 */

// The criteria an admin uses to evaluate a recruiter
function buildApprovalCriteria(r: {
    recruiter_name: string
    company_name: string
    company_website: string | null
    company_description: string | null
    email: string | null
    account_status: string | null
}) {
    const criteria = [
        {
            key: 'has_recruiter_name',
            label: 'Recruiter name provided',
            passed: Boolean(r.recruiter_name?.trim()),
            weight: 20,
        },
        {
            key: 'has_company_name',
            label: 'Company name provided',
            passed: Boolean(r.company_name?.trim()),
            weight: 25,
        },
        {
            key: 'has_company_website',
            label: 'Company website provided',
            passed: Boolean(r.company_website?.trim()),
            weight: 20,
        },
        {
            key: 'has_company_description',
            label: 'Company description provided',
            passed: Boolean(r.company_description?.trim()),
            weight: 20,
        },
        {
            key: 'has_valid_email',
            label: 'Email address on file',
            passed: Boolean(r.email?.trim()),
            weight: 15,
        },
    ]

    const score = criteria.reduce(
        (total, c) => total + (c.passed ? c.weight : 0),
        0
    )

    const recommendation =
        score >= 80
            ? 'Strong — all key details present'
            : score >= 50
                ? 'Moderate — some details missing'
                : 'Weak — insufficient profile information'

    return { criteria, score, recommendation }
}

export async function GET(req: NextRequest) {
    const { user, error } = await requireRole(req, 'admin')
    if (!user) return error

    const supabase = createServerClient()

    // Fetch recruiter profiles + user email + account_status
    const { data, error: dbError } = await supabase
        .from('recruiter_profiles')
        .select(`
            id,
            recruiter_name,
            company_name,
            company_website,
            company_description,
            company_logo_url,
            is_verified,
            created_at,
            updated_at,
            users!inner (
                email,
                account_status
            )
        `)
        .order('created_at', { ascending: false })

    if (dbError) return res.serverError(dbError.message)

    // Fetch internship counts per recruiter in one query
    const { data: internshipCounts } = await supabase
        .from('internships')
        .select('recruiter_id')

    // Build a count map
    const countMap: Record<string, number> = {}
    for (const row of internshipCounts ?? []) {
        countMap[row.recruiter_id] = (countMap[row.recruiter_id] ?? 0) + 1
    }

    // Assemble response
    const recruiters = (data ?? []).map((r) => {
        const userInfo = (r.users as unknown) as { email: string; account_status: string } | null
        const email = userInfo?.email ?? null
        const account_status = userInfo?.account_status ?? null

        const { criteria, score, recommendation } = buildApprovalCriteria({
            recruiter_name: r.recruiter_name,
            company_name: r.company_name,
            company_website: r.company_website ?? null,
            company_description: r.company_description ?? null,
            email,
            account_status,
        })

        return {
            id: r.id,
            // ── Profile fields (what admin sees) ───────────────────
            recruiter_name: r.recruiter_name,
            company_name: r.company_name,
            company_website: r.company_website ?? null,
            company_description: r.company_description ?? null,
            company_logo_url: r.company_logo_url ?? null,
            email,
            account_status,
            // ── Status ─────────────────────────────────────────────
            is_verified: r.is_verified,
            verification_status: r.is_verified ? 'approved' : 'pending',
            registered_at: r.created_at,
            last_updated_at: r.updated_at,
            // ── Activity ───────────────────────────────────────────
            internships_posted: countMap[r.id] ?? 0,
            // ── Approval criteria (the checklist) ──────────────────
            approval_criteria: criteria,
            profile_score: score,
            admin_recommendation: recommendation,
        }
    })

    return res.ok({
        summary: {
            total: recruiters.length,
            pending: recruiters.filter((r) => !r.is_verified).length,
            approved: recruiters.filter((r) => r.is_verified).length,
            suspended: recruiters.filter((r) => r.account_status === 'suspended').length,
        },
        recruiters,
    })
}
