# Cherry Bloom TeamTrack

Build the foundation of a real working application called TeamTrack.

TeamTrack is a real-time team attendance and work management system.

IMPORTANT:

Use React + TypeScript + Tailwind CSS.

Use Supabase for authentication and PostgreSQL.

This must be a REAL application, not a static mockup.

Do not hardcode data.

Do not use a black background.

Use a professional light SaaS design.

DESIGN:

Background: #F8F7F4

Cards: white

Primary accent: muted lavender #6B5B95

Secondary accents: soft sage and beige

Text: #263238

Borders: #E6E3DE

Use Inter or Manrope.

Use Lucide icons.

Keep everything perfectly aligned.

No neon colors.

No cyberpunk design.

No dark theme.

No excessive gradients.

No excessive animations.

Create these pages:

Login

Admin Dashboard

Team Member Dashboard

Team Members

Attendance

Profile

Settings

AUTHENTICATION:

Use Supabase Auth.

Roles:

ADMIN

FRONTEND

BACKEND

AIML

UIUX

Create role-based routing.

ADMIN:

Can access all pages.

Can manage team members.

TEAM MEMBER:

Can only access their own profile and data.

DATABASE:

Create Supabase tables:

profiles
departments
attendance
work_sessions

profiles:

id

user_id

full_name

email

avatar_url

role

department_id

joining_date

working_type

status

created_at

updated_at

departments:

id

name

created_at

attendance:

id

user_id

date

login_time

logout_time

working_type

status

total_working_seconds

created_at

work_sessions:

id

user_id

login_time

logout_time

working_type

status

created_at

WORKING TYPES:

Office

Remote

Hybrid

ATTENDANCE:

Team members must be able to:

Check In

Check Out

Select working type

See today's login time

See logout time

See current working duration

Calculate working duration from real timestamps.

Do not hardcode working hours.

ADMIN DASHBOARD:

Show real Supabase data:

Total team members

Online members

Present today

Absent today

Average working hours

Create a live team status table:

Member
Role
Status
Login Time
Working Type
Working Duration

Use real database values.

REAL-TIME:

Enable Supabase Realtime for attendance/work_sessions.

When a member checks in or checks out, the Admin dashboard should update automatically without refreshing the page.

SECURITY:

Create Supabase Row Level Security policies.

Admin:

Can view/manage all members and attendance.

Team member:

Can view their own profile.

Can view their own attendance.

Can create their own attendance records.

Cannot modify another user's records.

Cannot access Admin functionality.

Do not expose service-role keys or private secrets in frontend code.

Use environment variables for Supabase configuration.

Create .env.example.

Create realistic seed/demo data.

Do not hardcode dashboard numbers in React.

Make every button functional.

First complete this foundation and verify that authentication, database, attendance, RLS and realtime functionality work correctly before adding additional modules. project  name as : cherry Bloom , and use logo as cherry Symbol build real time project

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
