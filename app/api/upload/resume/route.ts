import { NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { requireRole, res } from '@/lib/api-auth'

/**
 * POST /api/upload/resume
 *
 * Accepts a PDF file via multipart/form-data (field name: "file").
 * Uploads it to Supabase Storage bucket "resumes".
 * Updates the student's resume_url in student_profiles.
 * Returns the public URL.
 *
 * ── SETUP REQUIRED IN SUPABASE ──────────────────────────────────────────────
 * 1. Go to Supabase Dashboard → Storage → New Bucket
 *    Name: resumes
 *    Public: YES (so recruiters can view the PDF)
 * 2. Go to Storage → Policies → resumes bucket → Add policy:
 *    Authenticated users can INSERT and SELECT their own folder.
 * ────────────────────────────────────────────────────────────────────────────
 *
 * Max size : 5 MB
 * Type     : application/pdf only
 * Path     : resumes/{student_id}/resume_{timestamp}.pdf
 */

const BUCKET = 'resumes'
const MAX_BYTES = 5 * 1024 * 1024 // 5 MB

export async function POST(req: NextRequest) {
    // Only students can upload a resume
    const { user, error } = await requireRole(req, 'student')
    if (!user) return error

    // ── Parse multipart form ──────────────────────────────────────────────────
    let formData: FormData
    try {
        formData = await req.formData()
    } catch {
        return res.badRequest('Could not parse form data. Send multipart/form-data with a "file" field.')
    }

    const file = formData.get('file') as File | null

    if (!file) {
        return res.badRequest('No file provided. Include a "file" field in the form data.')
    }

    // ── Validate type ─────────────────────────────────────────────────────────
    if (file.type !== 'application/pdf') {
        return res.badRequest(`Invalid file type "${file.type}". Only PDF files (application/pdf) are accepted.`)
    }

    // ── Validate size ─────────────────────────────────────────────────────────
    if (file.size > MAX_BYTES) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(2)
        return res.badRequest(`File is ${sizeMb} MB. Maximum allowed size is 5 MB.`)
    }

    if (file.size === 0) {
        return res.badRequest('File is empty.')
    }

    const supabase = createServerClient()

    // ── Convert File → Uint8Array for upload ──────────────────────────────────
    const arrayBuffer = await file.arrayBuffer()
    const bytes = new Uint8Array(arrayBuffer)

    // Unique path per student — upsert = overwrite old resume
    const storagePath = `${user.id}/resume_${Date.now()}.pdf`

    // ── Upload to Supabase Storage ────────────────────────────────────────────
    const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, bytes, {
            contentType: 'application/pdf',
            upsert: true,
        })

    if (uploadError) {
        // Give a clear message if the bucket doesn't exist yet
        if (uploadError.message.toLowerCase().includes('bucket') || uploadError.message.toLowerCase().includes('not found')) {
            return res.serverError(
                `Storage bucket "${BUCKET}" does not exist. ` +
                `Create it in Supabase Dashboard → Storage → New Bucket (name: "${BUCKET}", set to Public).`
            )
        }
        return res.serverError(`Upload failed: ${uploadError.message}`)
    }

    // ── Get public URL ────────────────────────────────────────────────────────
    const { data: urlData } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(storagePath)

    const publicUrl = urlData.publicUrl

    // ── Try to update student_profiles if the row already exists ─────────────
    // (During first-time profile completion the row doesn't exist yet — that's fine.
    //  The caller will include resume_url in the INSERT. We silently skip if no row.)
    const { data: existingProfile } = await supabase
        .from('student_profiles')
        .select('id')
        .eq('id', user.id)
        .maybeSingle()

    if (existingProfile) {
        const { error: updateError } = await supabase
            .from('student_profiles')
            .update({
                resume_url: publicUrl,
                updated_at: new Date().toISOString(),
            })
            .eq('id', user.id)

        if (updateError) {
            return res.serverError(`File uploaded but failed to save URL to profile: ${updateError.message}`)
        }
    }

    return res.created({
        message: existingProfile
            ? 'Resume uploaded and saved to your profile.'
            : 'Resume uploaded. Include the resume_url in your profile submission.',
        resume_url: publicUrl,
        file_name: file.name,
        size_bytes: file.size,
    })
}
