"use client"

import { useState } from "react"
import { supabase } from "@/lib/supabase"
import { useRouter } from "next/navigation"

export default function Login() {
    const router = useRouter()
    const [loading, setLoading] = useState(false)

    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")

    const handleLogin = async () => {
        if (!email.trim() || !password.trim()) {
            alert("Please enter your email and password.")
            return
        }

        setLoading(true)

        const { data, error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
        })

        if (error) {
            alert(error.message)
            setLoading(false)
            return
        }

        const user = data.user

        if (!user) {
            setLoading(false)
            return
        }

        // Fetch user from users table to get role
        const { data: userData, error: fetchError } = await supabase
            .from("users")
            .select("role")
            .eq("id", user.id)
            .limit(1)
            .maybeSingle()

        if (fetchError || !userData) {
            alert(fetchError?.message || "User profile not found.")
            setLoading(false)
            return
        }

        const role = userData.role

        // Assume profile completed logic based on fetching their specific profile
        let profileCompleted = false
        if (role === "student") {
            const { data: sData } = await supabase.from("student_profiles").select("id").eq("id", user.id).limit(1).maybeSingle()
            profileCompleted = !!sData
        } else if (role === "recruiter") {
            const { data: rData } = await supabase.from("recruiter_profiles").select("id").eq("id", user.id).limit(1).maybeSingle()
            profileCompleted = !!rData
        } else if (role === "admin") {
            profileCompleted = true
        }

        setLoading(false)

        if (!profileCompleted) {
            router.push("/complete-profile")
            return
        }

        if (role === "student") {
            router.push("/student/dashboard")
        } else if (role === "recruiter") {
            router.push("/recruiter/dashboard")
        } else if (role === "admin") {
            router.push("/admin/dashboard")
        } else {
            alert("Unknown role. Please contact support.")
        }
    }

    return (
        <div className="flex h-screen flex-col items-center justify-center gap-4">
            <input
                placeholder="Email"
                type="email"
                className="border p-2 w-64"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
            />
            <input
                type="password"
                placeholder="Password"
                className="border p-2 w-64"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
            />
            <button
                onClick={handleLogin}
                disabled={loading}
                className="bg-green-500 px-4 py-2 text-white disabled:opacity-50"
            >
                {loading ? "Logging in..." : "Login"}
            </button>
        </div>
    )
}