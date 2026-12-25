'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export type AdminUser = { id: string; name: string; roll: string | null; role: 'student' | 'teacher' | 'admin'; face: boolean }
export type AdminCourse = { id: string; code: string; name: string; teacherId: string | null; students: string[] }

const field = 'rounded-md border border-rule bg-white px-2 py-1.5 text-sm'
const btn = 'rounded-md border border-ink px-3 py-1.5 text-sm font-semibold hover:bg-ink hover:text-white disabled:opacity-40'

export default function AdminPanel({ courses, users }: { courses: AdminCourse[]; users: AdminUser[] }) {
  const router = useRouter()
  const supabase = createClient()
  const [error, setError] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [teacher, setTeacher] = useState('')
  const teachers = users.filter((u) => u.role === 'teacher' || u.role === 'admin')
  const students = users.filter((u) => u.role === 'student')
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? 'Unknown'

  async function run(action: PromiseLike<{ error: { message: string } | null }>) {
    setError(null)
    const { error: err } = await action
    if (err) setError(err.message)
    router.refresh()
  }

  async function setRole(id: string, role: string) {
    setError(null)
    const res = await fetch('/api/admin/role', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, role }) })
    if (!res.ok) setError((await res.json()).error ?? 'Could not change the role')
    router.refresh()
  }

  return (
    <div className="space-y-8">
      {error && <p role="alert" className="rounded-md border border-[#c8301f] bg-white p-3 text-sm font-medium text-[#c8301f]">{error}</p>}

      <section>
        <h2 className="mb-2 font-[family-name:var(--font-display)] text-3xl font-semibold">Courses</h2>
        <form
          className="mb-4 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            run(supabase.from('courses').insert({ code, name, teacher_id: teacher || null }))
            setCode('')
            setName('')
          }}
        >
          <label className="text-sm font-medium">Code<input className={`${field} mt-1 block w-28`} value={code} onChange={(e) => setCode(e.target.value)} required placeholder="WEB-301" /></label>
          <label className="text-sm font-medium">Name<input className={`${field} mt-1 block w-52`} value={name} onChange={(e) => setName(e.target.value)} required placeholder="Web Design" /></label>
          <label className="text-sm font-medium">Teacher
            <select className={`${field} mt-1 block`} value={teacher} onChange={(e) => setTeacher(e.target.value)}>
              <option value="">Not assigned</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <button className={btn}>Add course</button>
        </form>
        <div className="grid gap-4 md:grid-cols-2">
          {courses.map((c) => {
            const free = students.filter((s) => !c.students.includes(s.id))
            return (
              <div key={c.id} className="rounded-md border border-rule bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-[family-name:var(--font-display)] text-2xl font-semibold leading-tight">{c.name}</h3>
                    <p className="text-sm text-muted">{c.code}</p>
                  </div>
                  <select aria-label={`Teacher for ${c.name}`} className={field} value={c.teacherId ?? ''} onChange={(e) => run(supabase.from('courses').update({ teacher_id: e.target.value || null }).eq('id', c.id))}>
                    <option value="">No teacher</option>
                    {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {c.students.map((sid) => (
                    <li key={sid} className="flex items-center gap-1 rounded-full border border-rule px-2.5 py-0.5 text-xs">
                      {nameOf(sid)}
                      <button aria-label={`Remove ${nameOf(sid)} from ${c.name}`} className="font-bold text-muted hover:text-[#c8301f]" onClick={() => run(supabase.from('enrollments').delete().eq('course_id', c.id).eq('student_id', sid))}>×</button>
                    </li>
                  ))}
                  {c.students.length === 0 && <li className="text-sm text-muted">No students yet.</li>}
                </ul>
                {free.length > 0 && (
                  <select aria-label={`Add a student to ${c.name}`} className={`${field} mt-3`} value="" onChange={(e) => e.target.value && run(supabase.from('enrollments').insert({ course_id: c.id, student_id: e.target.value }))}>
                    <option value="">Add a student…</option>
                    {free.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-1 font-[family-name:var(--font-display)] text-3xl font-semibold">People</h2>
        <p className="mb-3 text-sm text-muted">Students sign up on their own. Promote someone to teacher here.</p>
        <div className="overflow-x-auto rounded-md border border-rule bg-white">
          <table className="w-full min-w-max text-sm">
            <thead>
              <tr className="border-b border-rule text-left"><th scope="col" className="px-3 py-2">Name</th><th scope="col" className="px-3 py-2">Roll no</th><th scope="col" className="px-3 py-2">Role</th><th scope="col" className="px-3 py-2">Face</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-rule last:border-0">
                  <td className="px-3 py-2 font-semibold">{u.name}</td>
                  <td className="px-3 py-2 text-muted">{u.roll ?? ''}</td>
                  <td className="px-3 py-2">
                    <select aria-label={`Role for ${u.name}`} className={field} value={u.role} onChange={(e) => setRole(u.id, e.target.value)}>
                      <option value="student">Student</option>
                      <option value="teacher">Teacher</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    {u.face ? (
                      <span className="flex items-center gap-3">
                        <span style={{ color: '#1f8a70' }}>Enrolled</span>
                        <button className="font-semibold text-[#c8301f] underline" onClick={() => window.confirm(`Delete the face data of ${u.name}?`) && run(supabase.from('face_templates').delete().eq('student_id', u.id))}>Delete</button>
                      </span>
                    ) : (
                      <span className="text-muted">None</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
