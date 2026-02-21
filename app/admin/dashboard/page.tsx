"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { useRouter } from "next/navigation"

interface Criterion {
    key: string
    label: string
    passed: boolean
    weight: number
}

interface Recruiter {
    id: string
    recruiter_name: string
    company_name: string
    company_website: string | null
    company_description: string | null
    company_logo_url: string | null
    email: string | null
    account_status: string | null
    is_verified: boolean
    verification_status: string
    registered_at: string
    last_updated_at: string
    internships_posted: number
    approval_criteria: Criterion[]
    profile_score: number
    admin_recommendation: string
}

interface Summary {
    total: number
    pending: number
    approved: number
    suspended: number
}

export default function AdminDashboard() {
    const router = useRouter()
    const [recruiters, setRecruiters] = useState<Recruiter[]>([])
    const [summary, setSummary] = useState<Summary | null>(null)
    const [loading, setLoading] = useState(true)
    const [actionLoading, setActionLoading] = useState<string | null>(null)

    useEffect(() => {
        const load = async () => {
            const { data: sessionData } = await supabase.auth.getSession()
            const token = sessionData.session?.access_token
            if (!token) { router.push("/login"); return }

            const res = await fetch("/api/admin/recruiters", {
                headers: { Authorization: `Bearer ${token}` },
            })

            if (res.status === 401 || res.status === 403) {
                router.push("/login"); return
            }

            const json = await res.json()
            if (res.ok) {
                setSummary(json.summary)
                setRecruiters(json.recruiters)
            }
            setLoading(false)
        }
        load()
    }, [router])

    const updateRecruiter = async (id: string, body: Record<string, unknown>) => {
        setActionLoading(id)
        const { data: sessionData } = await supabase.auth.getSession()
        const token = sessionData.session?.access_token
        if (!token) return

        const res = await fetch(`/api/admin/recruiters/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify(body),
        })

        const json = await res.json()
        if (!res.ok) { alert(json.error ?? "Action failed."); setActionLoading(null); return }

        // Refresh the list
        const listRes = await fetch("/api/admin/recruiters", {
            headers: { Authorization: `Bearer ${token}` },
        })
        const listJson = await listRes.json()
        if (listRes.ok) { setSummary(listJson.summary); setRecruiters(listJson.recruiters) }
        setActionLoading(null)
    }

    const scoreColor = (score: number) =>
        score >= 80 ? "text-green-600" : score >= 50 ? "text-yellow-600" : "text-red-600"

    if (loading) return <div className="p-10">Loading recruiters...</div>

    return (
        <div className="p-10 max-w-5xl mx-auto">
            <h1 className="text-2xl font-bold mb-2">Admin — Recruiter Verification</h1>

            {/* ── Summary bar ── */}
            {summary && (
                <div className="flex gap-6 mb-8 text-sm">
                    <span className="bg-gray-100 px-3 py-1 rounded">Total: <strong>{summary.total}</strong></span>
                    <span className="bg-yellow-100 px-3 py-1 rounded">Pending: <strong>{summary.pending}</strong></span>
                    <span className="bg-green-100 px-3 py-1 rounded">Approved: <strong>{summary.approved}</strong></span>
                    <span className="bg-red-100 px-3 py-1 rounded">Suspended: <strong>{summary.suspended}</strong></span>
                </div>
            )}

            {recruiters.length === 0 && <p className="text-gray-500">No recruiters registered yet.</p>}

            {recruiters.map((rec) => (
                <div key={rec.id} className="border rounded p-5 mb-6 shadow-sm">

                    {/* ── Header ── */}
                    <div className="flex items-start justify-between mb-3">
                        <div>
                            <h2 className="text-lg font-bold">{rec.company_name}</h2>
                            <p className="text-sm text-gray-500">Contact: {rec.recruiter_name}</p>
                            <p className="text-sm text-gray-500">Email: {rec.email ?? "—"}</p>
                        </div>
                        <span className={`text-xs font-semibold px-2 py-1 rounded ${rec.is_verified ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>
                            {rec.is_verified ? "✅ Approved" : "⏳ Pending"}
                        </span>
                    </div>

                    {/* ── Company details ── */}
                    <div className="mb-4 space-y-1 text-sm">
                        {rec.company_website
                            ? <p>🌐 <a href={rec.company_website} target="_blank" rel="noopener noreferrer" className="text-blue-500 underline">{rec.company_website}</a></p>
                            : <p className="text-red-500">🌐 No website provided</p>}
                        {rec.company_description
                            ? <p className="text-gray-700">📝 {rec.company_description}</p>
                            : <p className="text-red-500">📝 No company description provided</p>}
                        <p className="text-gray-400">Registered: {new Date(rec.registered_at).toLocaleDateString()}</p>
                        <p className="text-gray-400">Internships posted: <strong>{rec.internships_posted}</strong></p>
                    </div>

                    {/* ── Approval Criteria Checklist ── */}
                    <div className="bg-gray-50 rounded p-3 mb-4">
                        <p className="text-xs font-semibold text-gray-600 mb-2">APPROVAL CRITERIA</p>
                        <div className="space-y-1">
                            {rec.approval_criteria.map((c) => (
                                <div key={c.key} className="flex items-center gap-2 text-sm">
                                    <span>{c.passed ? "✅" : "❌"}</span>
                                    <span className={c.passed ? "text-gray-700" : "text-red-500"}>{c.label}</span>
                                    <span className="text-xs text-gray-400 ml-auto">{c.weight} pts</span>
                                </div>
                            ))}
                        </div>
                        <div className="mt-3 pt-2 border-t flex items-center justify-between">
                            <span className={`font-bold text-sm ${scoreColor(rec.profile_score)}`}>
                                Profile Score: {rec.profile_score}/100
                            </span>
                            <span className="text-xs text-gray-500 italic">{rec.admin_recommendation}</span>
                        </div>
                    </div>

                    {/* ── Actions ── */}
                    <div className="flex flex-wrap gap-3">
                        {!rec.is_verified ? (
                            <button
                                disabled={actionLoading === rec.id}
                                onClick={() => updateRecruiter(rec.id, { is_verified: true })}
                                className="bg-green-500 text-white px-4 py-1.5 text-sm rounded disabled:opacity-50"
                            >
                                {actionLoading === rec.id ? "..." : "✅ Approve"}
                            </button>
                        ) : (
                            <button
                                disabled={actionLoading === rec.id}
                                onClick={() => updateRecruiter(rec.id, { is_verified: false })}
                                className="bg-yellow-500 text-white px-4 py-1.5 text-sm rounded disabled:opacity-50"
                            >
                                {actionLoading === rec.id ? "..." : "↩ Revoke Approval"}
                            </button>
                        )}

                        {rec.account_status !== "suspended" ? (
                            <button
                                disabled={actionLoading === rec.id}
                                onClick={() => updateRecruiter(rec.id, { suspend: true })}
                                className="bg-red-500 text-white px-4 py-1.5 text-sm rounded disabled:opacity-50"
                            >
                                🚫 Suspend Account
                            </button>
                        ) : (
                            <button
                                disabled={actionLoading === rec.id}
                                onClick={() => updateRecruiter(rec.id, { suspend: false })}
                                className="bg-blue-500 text-white px-4 py-1.5 text-sm rounded disabled:opacity-50"
                            >
                                ♻️ Unsuspend
                            </button>
                        )}
                    </div>

                    {rec.account_status === "suspended" && (
                        <p className="text-red-600 text-xs mt-2 font-semibold">⚠️ This account is suspended.</p>
                    )}
                </div>
            ))}
        </div>
    )
}