# Face Attendance: 3-minute demo (Muhammad Ali, 24MDB-CS612, UET Mardan)

## Scope of this version
This first version is for **teachers and the department admin only**. Students do not log in. They only stand in front of the teacher's camera. A page where students check their own attendance is planned for the next version (it is already written but switched off in `src/lib/features.ts`).

## Say first (20 seconds)
"Taking attendance wastes class time, and students can mark attendance for friends.
My project does it by face. A student introduces themselves to the teacher's camera once. After that, attendance is automatic: the camera recognises them, and anyone not scanned is marked absent."

## Before you present (5 minutes)
1. Sign in as the teacher on the laptop with a webcam. Open **My classes**, then **Open the classroom screen**. Click **Start classroom screen** and allow the camera.
2. In the admin account, make sure the course has a timetable slot that covers the demo time (Administration, Courses, Weekly timetable). The class then opens by itself.
3. Register 2 or 3 classmates (next section) so the demo is real.

## Simplest flow: a new face introduces itself
1. A person who has never been seen stands in front of the camera. After a moment the screen says **New face. Who are you?**
2. They type their name (roll number optional), tick the consent box and press **Register and mark me present**. The camera takes three quick scans.
3. They get a unique ID code (for example FA-00019), are enrolled in all of that teacher's classes, and are marked present at once.
4. The next time, the camera recognises them by itself and marks them present. No typing.
5. When the class closes, everyone enrolled who was not scanned is marked absent. Tomorrow the same happens again.

## Demo (2 minutes)
1. **Register (30 s):** on the classroom screen, under *Register a student*, choose a classmate, tick the consent box and press **Scan face**. They follow the three prompts. The page says they are registered. If they are not on the list, use *Add them* (name and roll number).
2. **Automatic attendance (45 s):** the class is already open (it opened from the timetable). The classmate steps in front of the camera and blinks once. A big green *Welcome, Ali* appears with a beep, and their name turns green in the roster. Nobody pressed a button.
3. Hold up a photo of the classmate: it does **not** mark them (blink check).
4. **Absent is automatic (15 s):** at the class end time, or after you close it, everyone not scanned is marked **Absent**. (Use *Close class* if you do not want to wait.)
5. **Report (30 s):** open **Attendance report**: students by date, percentages, a red warning under 75%, and a CSV download. 

## Teacher dashboard (show this to match the brief)
- **Daily attendance** (`/teacher/dashboard`): pick any date, see Present, Late, Absent and Waiting totals, every student's roll number, code, course and the **exact face-scan time** (with seconds). Filter by course or status, search by name, roll number or code, and **download that day as CSV**.
- **All students** (`/teacher/students`): every registered student with roll number, code, courses, whether their face is registered and their attendance percentage. Search box included.
- **Student history** (click any name): full attendance by course and by date with scan times, and a CSV of that student.
- The roll number is required when a new face registers.

## Categories, settings and details
- **My classes**: every course card shows Theory or Lab, code, students, teacher, room and the weekly timetable. The classroom screen shows the category and room of the running class.
- **Settings** (`/teacher/settings`): late time, pass mark and blink default. Only the administrator can change them; a teacher can read them. The page also shows what the system holds (courses, students, faces, classes, records) and the fixed rules.
- **Edit details** (student page): change a student's name or roll number, or delete the student. A teacher can only delete a student who is on their own courses alone.
- **Registration** takes five angles: straight, left, right, up and down.
- **Student page**: profile card with code, registration and consent dates, first and latest scan, and every course with its category.

## Say last (20 seconds)
"No roll call, no proxy attendance. Register once, then it runs by itself.
Face data is stored as numbers, not photos, with a consent box, and it can be deleted."

## If the teacher asks
- **Does the photo get saved?** No. The browser turns the face into 128 numbers. Only those are saved.
- **Where does recognition run?** In the browser on the classroom laptop. No paid AI service.
- **Can a photo fool it?** A basic system can be fooled. A blink check stops a held-up photo. A video could still fool it. That is a known limit.
- **Can one person register twice?** No. A face that is already registered to someone else is refused.
- **How does a class open by itself?** Each course has a weekly timetable. The classroom screen checks it every minute, opens the class from 10 minutes before the start, and closes it at the end time. The rest become absent.
- **What if nobody opens the classroom screen?** No class is created and no absences are invented. The classroom screen must be running.
- **When is a student late?** A scan more than 15 minutes after the class starts.
- **What if the light is bad?** Accuracy drops. The teacher can mark anyone by hand from the report.
- **Is it secure?** Row-level security in the database: students see only their own records, and only the course teacher can mark, register or read faces.
- **What did you build?** Next.js website, Supabase database, login and real-time updates, face-api.js face recognition, timetable automation, teacher report, admin page.

## Demo accounts
Created by `scripts/seed-demo.mjs`. Passwords are in the gitignored file `.demo-accounts.txt`:
`teacher@attendance.demo` and `student01@attendance.demo` to `student10@attendance.demo`. The demo students have no faces, so register real classmates for the live demo.

## Tests (run from the project folder)
- `node scripts/test-match.mjs`: face matching, blink and duplicate rules.
- `npx dotenv -e .env.local -- node scripts/test-db.mjs`: permissions, late rule, automatic open and close.
- `npx dotenv -e .env.local -- node scripts/test-api.mjs` (dev server running): registration and add-student routes.
