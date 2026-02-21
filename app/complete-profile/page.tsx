"use client"

import { useState, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { useRouter } from "next/navigation"

export default function CompleteProfile() {
    const router = useRouter()
    const [loading, setLoading] = useState(false)
    const [role, setRole] = useState<string | null>(null)
    const [userId, setUserId] = useState<string | null>(null)

    // Student fields
    const [fullName, setFullName] = useState("")
    const [bio, setBio] = useState("")
    const [university, setUniversity] = useState("")
    const [degree, setDegree] = useState("")
    const [branch, setBranch] = useState("")
    const [graduationYear, setGraduationYear] = useState("")
    const [skills, setSkills] = useState("")
    const [linkedinUrl, setLinkedinUrl] = useState("")
    const [githubUrl, setGithubUrl] = useState("")

    // Resume — file instead of URL
    const [resumeFile, setResumeFile] = useState<File | null>(null)
    const [resumeError, setResumeError] = useState<string | null>(null)
    const [uploadedResumeUrl, setUploadedResumeUrl] = useState<string | null>(null)
    const [uploadingResume, setUploadingResume] = useState(false)

    // Recruiter fields
    const [recruiterName, setRecruiterName] = useState("")
    const [companyName, setCompanyName] = useState("")
    const [companyWebsite, setCompanyWebsite] = useState("")
    const [companyDescription, setCompanyDescription] = useState("")

    useEffect(() => {
        const fetchRole = async () => {
            const { data: authData } = await supabase.auth.getUser()
            if (!authData.user) {
                router.push("/login")
                return
            }

            setUserId(authData.user.id)

            const { data: userData } = await supabase
                .from("users")
                .select("role, name")
                .eq("id", authData.user.id)
                .limit(1)
                .maybeSingle()

            if (userData) {
                setRole(userData.role)
                if (userData.name) {
                    setFullName(userData.name)
                    setRecruiterName(userData.name)
                }
            }
        }

        fetchRole()
    }, [router])

    // ── Upload resume PDF to backend ────────────────────────────────────────
    const uploadResume = async (): Promise<string | null> => {
        if (!resumeFile) return null

        setUploadingResume(true)
        setResumeError(null)

        try {
            const { data: sessionData } = await supabase.auth.getSession()
            const token = sessionData.session?.access_token
            if (!token) {
                setResumeError("Not authenticated. Please log in again.")
                return null
            }

            const form = new FormData()
            form.append("file", resumeFile)

            const res = await fetch("/api/upload/resume", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: form,
            })

            const json = await res.json()

            if (!res.ok) {
                setResumeError(json.error ?? "Resume upload failed.")
                return null
            }

            setUploadedResumeUrl(json.resume_url)
            return json.resume_url as string
        } catch {
            setResumeError("Network error during resume upload.")
            return null
        } finally {
            setUploadingResume(false)
        }
    }

    const handleResumeFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setResumeError(null)
        setUploadedResumeUrl(null)
        const file = e.target.files?.[0] ?? null

        if (file) {
            if (file.type !== "application/pdf") {
                setResumeError("Only PDF files are allowed.")
                e.target.value = ""
                setResumeFile(null)
                return
            }
            if (file.size > 5 * 1024 * 1024) {
                setResumeError("File must be under 5 MB.")
                e.target.value = ""
                setResumeFile(null)
                return
            }
        }

        setResumeFile(file)
    }

    const handleSubmit = async () => {
        if (!userId || !role) return

        if (role === "student") {
            if (!fullName.trim() || !university.trim() || !degree.trim()) {
                alert("Please fill in your name, university, and degree.")
                return
            }
        }

        if (role === "recruiter") {
            if (!recruiterName.trim() || !companyName.trim()) {
                alert("Please fill in your name and company name.")
                return
            }
        }

        setLoading(true)

        try {
            if (role === "student") {
                // ── Upload resume first (if a file was selected) ──────────────
                let resumeUrl: string | null = null
                if (resumeFile) {
                    resumeUrl = await uploadResume()
                    if (!resumeUrl) {
                        // uploadResume already set the error
                        setLoading(false)
                        return
                    }
                }

                const skillsArray = skills.trim()
                    ? skills.split(",").map(s => s.trim()).filter(s => s.length > 0)
                    : null

                const { error: profileError } = await supabase
                    .from("student_profiles")
                    .insert([{
                        id: userId,
                        full_name: fullName.trim(),
                        university: university.trim(),
                        degree: degree.trim(),
                        branch: branch.trim() || null,
                        graduation_year: graduationYear ? parseInt(graduationYear) : null,
                        skills: skillsArray,
                        bio: bio.trim() || null,
                        linkedin_url: linkedinUrl.trim() || null,
                        github_url: githubUrl.trim() || null,
                        resume_url: resumeUrl,   // from PDF upload (or null)
                        profile_completed: true,
                    }])

                if (profileError) throw profileError
                router.push("/student/dashboard")

            } else if (role === "recruiter") {
                const { error: profileError } = await supabase
                    .from("recruiter_profiles")
                    .insert([{
                        id: userId,
                        recruiter_name: recruiterName.trim(),
                        company_name: companyName.trim(),
                        company_website: companyWebsite.trim() || null,
                        company_description: companyDescription.trim() || null,
                        is_verified: false,
                    }])

                if (profileError) throw profileError
                router.push("/recruiter/dashboard")
            }

        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "An error occurred"
            alert(message)
        } finally {
            setLoading(false)
        }
    }

    if (!role) {
        return <div className="flex h-screen items-center justify-center">Loading...</div>
    }

    return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 py-10">
            <h1 className="text-2xl font-bold">Complete Your Profile</h1>

            {/* ── STUDENT FIELDS ── */}
            {role === "student" && (
                <>
                    <input
                        placeholder="Full Name *"
                        className="border p-2 w-72"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                    />
                    <textarea
                        placeholder="Short bio (optional)"
                        className="border p-2 w-72 h-20"
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                    />
                    <input
                        placeholder="University *"
                        className="border p-2 w-72"
                        value={university}
                        onChange={(e) => setUniversity(e.target.value)}
                    />
                    <input
                        placeholder="Degree (e.g. B.Tech) *"
                        className="border p-2 w-72"
                        value={degree}
                        onChange={(e) => setDegree(e.target.value)}
                    />
                    <input
                        placeholder="Branch (e.g. Computer Science)"
                        className="border p-2 w-72"
                        value={branch}
                        onChange={(e) => setBranch(e.target.value)}
                    />
                    <input
                        placeholder="Graduation Year (e.g. 2026)"
                        className="border p-2 w-72"
                        type="number"
                        value={graduationYear}
                        onChange={(e) => setGraduationYear(e.target.value)}
                    />
                    <input
                        placeholder="Skills (comma-separated, e.g. React, Python)"
                        className="border p-2 w-72"
                        value={skills}
                        onChange={(e) => setSkills(e.target.value)}
                    />
                    <input
                        placeholder="LinkedIn URL (optional)"
                        className="border p-2 w-72"
                        value={linkedinUrl}
                        onChange={(e) => setLinkedinUrl(e.target.value)}
                    />
                    <input
                        placeholder="GitHub URL (optional)"
                        className="border p-2 w-72"
                        value={githubUrl}
                        onChange={(e) => setGithubUrl(e.target.value)}
                    />

                    {/* ── Resume PDF Upload ── */}
                    <div className="w-72">
                        <label className="block text-sm font-medium mb-1">
                            Resume (PDF, max 5 MB — optional)
                        </label>
                        <input
                            type="file"
                            accept="application/pdf"
                            className="border p-2 w-full text-sm"
                            onChange={handleResumeFileChange}
                            disabled={uploadingResume}
                        />
                        {resumeError && (
                            <p className="text-red-600 text-xs mt-1">{resumeError}</p>
                        )}
                        {uploadingResume && (
                            <p className="text-blue-500 text-xs mt-1">Uploading resume...</p>
                        )}
                        {uploadedResumeUrl && (
                            <p className="text-green-600 text-xs mt-1">
                                ✅ Resume uploaded.{" "}
                                <a href={uploadedResumeUrl} target="_blank" rel="noopener noreferrer" className="underline">
                                    View
                                </a>
                            </p>
                        )}
                        {resumeFile && !uploadedResumeUrl && !resumeError && (
                            <p className="text-gray-500 text-xs mt-1">
                                {resumeFile.name} ({(resumeFile.size / 1024).toFixed(0)} KB) — will upload on save
                            </p>
                        )}
                    </div>
                </>
            )}

            {/* ── RECRUITER FIELDS ── */}
            {role === "recruiter" && (
                <>
                    <input
                        placeholder="Your Name *"
                        className="border p-2 w-72"
                        value={recruiterName}
                        onChange={(e) => setRecruiterName(e.target.value)}
                    />
                    <input
                        placeholder="Company Name *"
                        className="border p-2 w-72"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                    />
                    <textarea
                        placeholder="Company Description (optional)"
                        className="border p-2 w-72 h-20"
                        value={companyDescription}
                        onChange={(e) => setCompanyDescription(e.target.value)}
                    />
                    <input
                        placeholder="Company Website (optional)"
                        className="border p-2 w-72"
                        value={companyWebsite}
                        onChange={(e) => setCompanyWebsite(e.target.value)}
                    />
                </>
            )}

            <button
                onClick={handleSubmit}
                disabled={loading || uploadingResume}
                className="bg-blue-500 text-white px-4 py-2 disabled:opacity-50"
            >
                {loading ? "Saving..." : "Save & Continue"}
            </button>
        </div>
    )
}