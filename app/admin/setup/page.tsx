"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

export default function AdminSetupPage() {
    const router = useRouter()
    const [email, setEmail] = useState("")
    const [secret, setSecret] = useState("")
    const [loading, setLoading] = useState(false)
    const [result, setResult] = useState<{ success: boolean; message: string } | null>(null)

    const handleSetup = async () => {
        if (!email.trim() || !secret.trim()) {
            alert("Please enter both email and secret.")
            return
        }

        setLoading(true)
        setResult(null)

        try {
            const res = await fetch("/api/admin/setup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: email.trim(), secret: secret.trim() }),
            })

            const data = await res.json()

            if (res.ok) {
                setResult({ success: true, message: data.message })
            } else {
                setResult({ success: false, message: data.error ?? "Something went wrong." })
            }
        } catch {
            setResult({ success: false, message: "Network error. Is the dev server running?" })
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="flex h-screen flex-col items-center justify-center gap-4">
            <h1 className="text-2xl font-bold">Admin Setup</h1>
            <p className="text-gray-500 text-sm">One-time admin account promotion</p>

            <input
                type="email"
                placeholder="Email of account to promote"
                className="border p-2 w-72"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
            />

            <input
                type="password"
                placeholder="Setup secret"
                className="border p-2 w-72"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
            />

            <button
                onClick={handleSetup}
                disabled={loading}
                className="bg-purple-600 text-white px-6 py-2 w-72 disabled:opacity-50"
            >
                {loading ? "Promoting..." : "Make Admin"}
            </button>

            {result && (
                <div
                    className={`p-3 w-72 text-sm rounded ${result.success ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                        }`}
                >
                    {result.message}
                    {result.success && (
                        <button
                            onClick={() => router.push("/login")}
                            className="block mt-2 underline text-blue-600"
                        >
                            Go to Login →
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}
