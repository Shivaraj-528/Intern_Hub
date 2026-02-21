"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { useParams, useRouter } from "next/navigation"

// ─── Types matching API response shape ───────────────────────────────────────

interface StudentInfo {
    full_name: string
    university: string | null
    degree: string | null
    branch: string | null
    graduation_year: number | null
    skills: string[]
    bio: string | null
    linkedin_url: string | null
    github_url: string | null
    resume_url: string | null
}

interface Applicant {
    id: string
    cover_letter: string
    portfolio_link: string | null
    resume_url: string | null
    status: string
    applied_at: string
    updated_at: string
    student: StudentInfo
}

interface ApiResponse {
    internship_title: string
    total: number
    applications: Applicant[]
}

const VALID_STATUSES = ["applied", "shortlisted", "rejected", "accepted"] as const

export default function ApplicantsPage() {
    const { id } = useParams()
    const router = useRouter()
    const [data, setData] = useState<ApiResponse | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const fetchApplicants = async () => {
            if (!id) return

            // Get the auth token to pass to our secure backend API
            const { data: sessionData } = await supabase.auth.getSession()
            const token = sessionData.session?.access_token

            if (!token) {
                router.push("/login")
                return
            }

            const res = await fetch(`/api/recruiter/internships/${id}/applicants`, {
                headers: { Authorization: `Bearer ${token}` },
            })

            if (res.status === 401 || res.status === 403) {
                router.push("/login")
                return
            }

            if (!res.ok) {
                const json = await res.json()
                setError(json.error ?? "Failed to load applicants.")
                setLoading(false)
                return
            }

            const json: ApiResponse = await res.json()
            setData(json)
            setLoading(false)
        }

        fetchApplicants()
    }, [id, router])

    const updateStatus = async (applicationId: string, newStatus: string) => {
        const { data: sessionData } = await supabase.auth.getSession()
        const token = sessionData.session?.access_token
        if (!token) return

        const res = await fetch(`/api/applications/${applicationId}`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ status: newStatus }),
        })

        if (!res.ok) {
            const json = await res.json()
            alert("Failed to update status: " + (json.error ?? "Unknown error"))
            return
        }

        // Optimistic update — reflect change in UI immediately
        setData((prev) => {
            if (!prev) return prev
            return {
                ...prev,
                applications: prev.applications.map((app) =>
                    app.id === applicationId ? { ...app, status: newStatus } : app
                ),
            }
        })
    }

    // ── Render ─────────────────────────────────────────────────────────────────

    if (loading) {
        return <div className="p-10"><p>Loading applicants...</p></div>
    }

    if (error) {
        return (
            <div className="p-10">
                <p className="text-red-600 font-semibold">{error}</p>
                <button
                    onClick={() => router.push("/recruiter/dashboard")}
                    className="mt-4 text-blue-500 underline"
                >
                    ← Back to Dashboard
                </button>
            </div>
        )
    }

    return (
        <div className="p-10">
            <button
                onClick={() => router.push("/recruiter/dashboard")}
                className="text-blue-500 underline mb-6 block"
            >
                ← Back to Dashboard
            </button>

            <h1 className="text-2xl font-bold mb-2">
                {data?.internship_title ?? "Applicants"}
            </h1>
            <p className="text-gray-500 mb-6">
                {data?.total ?? 0} application{(data?.total ?? 0) !== 1 ? "s" : ""}
            </p>

            {data?.applications.length === 0 && (
                <p className="text-gray-500">No applications yet for this internship.</p>
            )}

            {data?.applications.map((app) => (
                <div key={app.id} className="border p-4 mb-4 rounded">
                    <h2 className="font-semibold text-lg">{app.student.full_name}</h2>

                    {app.student.degree && (
                        <p className="text-sm text-gray-600">
                            {app.student.degree}
                            {app.student.branch ? ` — ${app.student.branch}` : ""}
                            {app.student.university ? ` @ ${app.student.university}` : ""}
                        </p>
                    )}

                    {app.student.graduation_year && (
                        <p className="text-sm text-gray-500">
                            Graduating: {app.student.graduation_year}
                        </p>
                    )}

                    {app.student.skills && app.student.skills.length > 0 && (
                        <p className="text-sm text-gray-500 mt-1">
                            Skills: {app.student.skills.join(", ")}
                        </p>
                    )}

                    {/* Resume link — prefer cover-letter resume_url, fall back to profile */}
                    {(app.resume_url ?? app.student.resume_url) && (
                        <a
                            href={app.resume_url ?? app.student.resume_url ?? "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-500 text-sm underline mt-1 block"
                        >
                            View Resume
                        </a>
                    )}

                    {app.student.linkedin_url && (
                        <a
                            href={app.student.linkedin_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-400 text-sm underline block"
                        >
                            LinkedIn Profile
                        </a>
                    )}

                    {app.portfolio_link && (
                        <a
                            href={app.portfolio_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-purple-500 text-sm underline block"
                        >
                            Portfolio
                        </a>
                    )}

                    <div className="mt-2 bg-gray-50 p-3 rounded text-sm">
                        <strong>Cover Letter:</strong>
                        <p className="mt-1 whitespace-pre-wrap">{app.cover_letter}</p>
                    </div>

                    <p className="text-xs text-gray-400 mt-2">
                        Applied: {new Date(app.applied_at).toLocaleDateString()}
                    </p>

                    <div className="mt-3">
                        <label className="text-sm font-medium mr-2">Update Status:</label>
                        <select
                            value={app.status}
                            className="border p-2"
                            onChange={(e) => updateStatus(app.id, e.target.value)}
                        >
                            {VALID_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                    {s.charAt(0).toUpperCase() + s.slice(1)}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            ))}
        </div>
    )
}