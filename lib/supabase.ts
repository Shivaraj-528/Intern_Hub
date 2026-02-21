import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// ─── Database Types (exact match to live Supabase schema) ─────────────────────

export type UserRole = 'student' | 'recruiter' | 'admin'
export type AccountStatus = 'active' | 'suspended'
export type ApplicationStatus = 'applied' | 'shortlisted' | 'rejected' | 'accepted'
export type InternshipStatus = 'open' | 'closed'

/** public.users */
export interface User {
    id: string            // FK → auth.users
    name?: string
    email: string
    role: UserRole
    account_status: AccountStatus
    created_at: string
}

/** public.student_profiles — PK id = auth.users.id */
export interface StudentProfile {
    id: string            // same as auth uid, NOT a separate user_id column
    full_name: string
    university?: string
    degree?: string
    branch?: string
    graduation_year?: number
    skills?: string[]     // text[] array
    bio?: string
    linkedin_url?: string
    github_url?: string
    resume_url?: string
    profile_completed: boolean
    created_at: string
    updated_at: string
}

/** public.recruiter_profiles — PK id = auth.users.id */
export interface RecruiterProfile {
    id: string            // same as auth uid
    company_name: string
    recruiter_name: string
    company_website?: string
    company_description?: string
    company_logo_url?: string
    is_verified: boolean  // boolean, NOT a string status
    created_at: string
    updated_at: string
}

/** public.internships */
export interface Internship {
    id: string
    recruiter_id: string  // FK → users.id
    title: string
    description: string
    duration?: string
    stipend?: string
    location?: string
    skills_required?: string[]
    eligibility?: string
    deadline?: string
    status: InternshipStatus  // 'open' | 'closed'
    created_at: string
    updated_at: string
}

/** public.applications */
export interface Application {
    id: string
    internship_id: string
    student_id: string
    cover_letter: string  // required
    portfolio_link?: string
    resume_url?: string
    status: ApplicationStatus
    applied_at: string
    updated_at: string
}

// ─────────────────────────────────────────────────────────────────────────────

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
