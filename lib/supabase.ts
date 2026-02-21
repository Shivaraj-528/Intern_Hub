import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// ─── Database Types (matches real schema) ────────────────────────────────────

export type UserRole = 'student' | 'recruiter'

export interface User {
    id: string
    name: string
    email: string
    role: UserRole
    bio?: string
    is_verified: boolean
    is_suspended: boolean
    profile_completed: boolean
    created_at: string
}

export interface StudentProfile {
    user_id: string
    college: string
    degree: string
    graduation_year?: string
    skills?: string
    resume_url?: string
    created_at: string
}

export interface RecruiterProfile {
    user_id: string
    bio?: string
    company_name: string
    company_website?: string
    designation: string
    location?: string
    linkedin_url?: string
    verification_status: string
    created_at: string
}

export interface Internship {
    id: string
    title: string
    description: string
    duration: string
    eligibility: string
    recruiter_id: string
    status: 'active' | 'closed'
    is_deleted: boolean
    created_at: string
}

export interface Application {
    id: string
    internship_id: string
    student_id: string
    status: 'applied' | 'shortlisted' | 'rejected' | 'accepted'
    applied_at: string
    updated_at: string
}

// ─────────────────────────────────────────────────────────────────────────────

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
