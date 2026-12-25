# Face Attendance: 3-minute demo (Muhammad Ali, 24MDB-CS612, UET Mardan)

## Say first (20 seconds)
"Taking attendance wastes class time, and students can mark attendance for friends.
My project marks attendance by face. The student looks at the camera and is present. Anyone not scanned is absent."

## Before you present (5 minutes)
1. Open the live site on your phone, create a student account, tap **Enrol my face** and finish the 3 quick scans.
2. Ask 2 or 3 classmates to do the same on their own phones.
3. Ask the department admin account (admin page) to add those students to a course, or use the demo course.
4. Sign in as the teacher on the laptop with a webcam. Allow the camera when the browser asks.

## Demo (2 minutes)
1. Teacher account on the laptop: **My classes**, then **Start class** on Web Design.
2. Click **Start camera**. A classmate steps in front of the camera and blinks once: a green **Present** banner appears and their name turns green in the roster.
3. Hold a photo of the classmate in front of the camera: it does NOT mark them (the blink check).
4. Click **Close class**. Everyone who was not scanned is now **Absent**.
5. Open **Attendance report**: a table of students by date, percentages, and a red warning for anyone below 75%. Download the CSV.
6. Open a student's phone: their own attendance percentage per course.

## Say last (20 seconds)
"No roll call, no proxy attendance, and the teacher gets a report automatically.
Face data is stored as numbers, not photos, with a consent box, and students can delete it."

## If the teacher asks
- **Does the photo get saved?** No. The browser turns the face into 128 numbers. Only those are saved.
- **Where does recognition run?** In the browser, on the teacher's laptop. No paid AI service.
- **Can a photo fool it?** A basic system can be fooled. I added a blink check, which a held-up photo cannot do. A video could still fool it. That is a known limit.
- **What if the light is bad?** Accuracy drops. The teacher can mark anyone by hand from the roster.
- **How is a student absent?** When the teacher closes the class, every enrolled student with no scan is marked absent. Classes nobody closes are closed automatically after the end time.
- **When is a student late?** A scan more than 15 minutes after the class starts.
- **Is it secure?** Row-level security in the database: students see only their own records, only the class's teacher can mark, and faces can only be read through the teacher's own class.
- **What did you build?** Next.js website, Supabase database and login with real-time updates, face-api.js face recognition, teacher report, admin page.

## Demo accounts
Created by `scripts/seed-demo.mjs`. The passwords are in the gitignored file `.demo-accounts.txt`:
`teacher@attendance.demo` and `student01@attendance.demo` to `student10@attendance.demo`. The 10 demo students have no faces, so mark them by hand.
