"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { useRouter } from "next/navigation"

export default function StudentDashboard() {
    const router = useRouter()
    const [internships, setInternships] = useState<any[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const checkAccess = async () => {
            const { data } = await supabase.auth.getUser()
            if (!data.user) {
                router.push("/login")
                return
            }

            const { data: userData } = await supabase
                .from("users")
                .select("role")
                .eq("id", data.user.id)
                .limit(1)
                .maybeSingle()

            // Non-student users get redirected immediately
            if (userData?.role !== "student") {
                router.push("/login")
                return
            }

            const { data: internshipsData, error } = await supabase
                .from("internships")
                .select("*")
                .eq("status", "open")
                .order("created_at", { ascending: false })

            if (internshipsData) setInternships(internshipsData)
            else if (error) console.error("Error fetching internships:", error.message)

            setLoading(false)
        }

        checkAccess()
    }, [router])

    return (
        <div className="p-10">
            <h1 className="text-2xl font-bold mb-6">Available Internships</h1>
            <button
                onClick={() => router.push("/student/applications")}
                className="bg-green-500 text-white px-4 py-2 mb-6"
            >
                My Applications
            </button>

            {loading && <p>Loading internships...</p>}

            {!loading && internships.length === 0 && <p>No internships available right now.</p>}

            {internships.map((internship) => (
                <div key={internship.id} className="border p-4 mb-4 rounded">
                    <h2 className="text-lg font-semibold">{internship.title}</h2>
                    <p className="text-gray-700 my-1">{internship.description}</p>
                    {internship.duration && <p className="text-sm text-gray-500">Duration: {internship.duration}</p>}
                    {internship.stipend && <p className="text-sm text-gray-500">Stipend: {internship.stipend}</p>}
                    {internship.location && <p className="text-sm text-gray-500">Location: {internship.location}</p>}
                    {internship.deadline && (
                        <p className="text-sm text-gray-500">
                            Deadline: {new Date(internship.deadline).toLocaleDateString()}
                        </p>
                    )}

                    <button
                        className="bg-blue-500 text-white px-3 py-1 mt-3"
                        onClick={async () => {
                            const { data } = await supabase.auth.getUser()
                            if (!data.user) { router.push("/login"); return }

                            const coverLetter = prompt("Please write a short cover letter for this application:")
                            if (!coverLetter || !coverLetter.trim()) {
                                alert("Cover letter is required to apply.")
                                return
                            }

                            const { error } = await supabase
                                .from("applications")
                                .insert([{
                                    internship_id: internship.id,
                                    student_id: data.user.id,
                                    cover_letter: coverLetter.trim(),
                                }])

                            if (error) {
                                // 23505 = unique violation (already applied)
                                if (error.code === "23505") {
                                    alert("You have already applied to this internship.")
                                } else {
                                    alert(error.message)
                                }
                            } else {
                                alert("Application submitted successfully!")
                            }
                        }}
                    >
                        Apply
                    </button>
                </div>
            ))}
        </div>
    )
}