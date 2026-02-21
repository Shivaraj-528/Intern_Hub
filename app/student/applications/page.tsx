"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { useRouter } from "next/navigation"

export default function StudentApplications() {
    const router = useRouter()
    const [applications, setApplications] = useState<any[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchApplications = async () => {
            const { data: authData } = await supabase.auth.getUser()
            if (!authData.user) {
                router.push("/login")
                return
            }

            const { data, error } = await supabase
                .from("applications")
                .select("*, internships(title)")
                .eq("student_id", authData.user.id)
                .order("applied_at", { ascending: false })

            if (data) setApplications(data)
            else if (error) console.error("Error fetching applications:", error.message)

            setLoading(false)
        }

        fetchApplications()
    }, [router])

    return (
        <div className="p-10">
            <h1 className="text-2xl font-bold mb-6">My Applications</h1>

            {loading && <p>Loading...</p>}

            {!loading && applications.length === 0 && <p>No applications yet</p>}

            {applications.map((app) => (
                <div key={app.id} className="border p-4 mb-4">
                    <h2 className="font-semibold">
                        {app.internships?.title ?? "Unknown Internship"}
                    </h2>
                    <p className="text-sm text-gray-500">
                        Applied: {new Date(app.applied_at).toLocaleDateString()}
                    </p>
                    <p>Status: <strong>{app.status}</strong></p>
                </div>
            ))}
        </div>
    )
}