# Campus Crowd Radar: 3-minute demo (Muhammad Ali, 24MDB-CS612, UET Mardan)

## Say first (20 seconds)
"At UET Mardan you never know if the cafeteria or the library is full until you walk there.
My project shows, live on a map, how busy each place is."

## Demo (2 minutes)
1. Open the live site on the laptop. Point at the real campus map: green = empty, red = crowded.
2. On your phone, sign in and tap **I'm here** at the Cafeteria.
3. Look at the laptop: the Cafeteria changes by itself, no refresh. This is the real-time part.
4. Tap **I left**. It updates again.
5. Open the admin page: charts show which places are busy at which hour.

## Say last (20 seconds)
"Students decide when to go. The university sees which places need more space.
It runs on a real database and updates live."

## If the teacher asks
- **How is it real-time?** Supabase pushes every new check-in to all open screens.
- **Is the data real?** The check-ins are real. The history charts and the "demo mode" crowd are simulated, and I say so.
- **How does it know someone left?** They tap "I left", or it expires after 45 minutes.
- **Can people cheat?** One check-in per account. Reports are rate-limited. Only admins can change places.
- **What did you build?** Next.js website, Supabase database and login, real OpenStreetMap/satellite map, Urdu and English, admin dashboard.

## Before presenting
- Sign in on the phone first. Turn on Demo mode in the admin page if few people are online.
- Open the site on both devices and check the Cafeteria is visible.
