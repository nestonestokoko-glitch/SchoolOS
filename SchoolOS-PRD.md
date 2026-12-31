# **SchoolOS: Complete School Management SaaS Product Plan**

**Document type:** Product Requirements Document (PRD), business plan, MVP specification, and technical blueprint.

**Working name:** SchoolOS
**Product category:** School Management SaaS / School ERP
**Initial target market:** Private schools in Bihar, India, with potential to expand across India.

# **1. Product Overview**

## **What is SchoolOS?**

SchoolOS is a cloud-based school management platform that helps schools manage their daily operations from one place.

Instead of using registers, spreadsheets, paper receipts, and multiple disconnected applications, schools can use SchoolOS to manage:

- Student admissions and records
- Teachers and staff
- Classes and sections
- Daily attendance
- School fees and payments
- Fee receipts and outstanding balances
- Exams and report cards
- Homework and assignments
- Timetables
- Parent communication
- School announcements
- Administrative reports

The platform will have separate dashboards for school owners, principals, administrators, accountants, teachers, parents, and students.

## **Product vision**

Build an affordable, easy-to-use school management system that saves administrative time, reduces mistakes, and improves communication between schools and parents.

## **Main product promise**

A school should be able to manage its students, attendance, fees, and parent communication without depending on registers and disconnected apps.

# **2. Target Customers**

## **Initial target market**

Start with private schools having:

- 200–2,000 students.
- One campus.
- Limited administrative staff.
- Manual or spreadsheet-based processes.
- A need for better fee management and parent communication.

Potential customers include:

- Private primary schools
- Middle schools
- High schools
- Senior secondary schools
- English-medium schools
- Local independent schools

## **Main buyers**

| Buyer | What they want |
| --- | --- |
| School owner | Control, financial visibility, reduced workload |
| Principal | Academic and administrative management |
| Administrator | Student records and school operations |
| Accountant | Fee collection, receipts, and dues |

## **Main users**

1. SaaS super administrator
2. School owner
3. Principal
4. School administrator
5. Accountant
6. Teacher
7. Class teacher
8. Parent or guardian
9. Student
10. Transport coordinator

# **3. Product Modules**

The platform should be divided into independent modules.

## **Module 1: Dashboard**

The dashboard is the first screen users see after logging in.

### **School owner dashboard**

Display:

- Total students
- Total teachers
- Total staff
- Today's attendance
- Monthly fee collection
- Outstanding fees
- Recent admissions
- Recent payments
- Important notifications

### **Principal dashboard**

Display:

- Daily attendance
- Class-wise attendance
- Teacher information
- Academic updates
- Pending administrative tasks
- Recent announcements

### **Accountant dashboard**

Display:

- Today's fee collection
- Monthly collection
- Outstanding fees
- Recent transactions
- Pending payments
- Payment reports

### **Teacher dashboard**

Display:

- Assigned classes
- Today's timetable
- Attendance tasks
- Homework
- Notices
- Upcoming examinations

## **Module 2: Student Management**

This module manages the complete student lifecycle.

### **Student information**

Each student should have:

- Student ID
- Admission number
- Full name
- Date of birth
- Gender, if required
- Student photograph
- Address
- Class
- Section
- Roll number
- Admission date
- Academic year
- Guardian information
- Student status

### **Guardian information**

- Guardian name
- Relationship with student
- Phone number
- Email
- Address
- Emergency contact
- Primary guardian status

One guardian should be able to manage multiple children under the same account.

### **Student management features**

- Add student
- Edit student
- View student profile
- Search student
- Filter by class
- Filter by section
- Upload documents
- Upload photograph
- Transfer student
- Archive student
- Export student information
- Import students using Excel or CSV

### **Student profile sections**

Each student profile should contain:

1. Personal information
2. Guardian information
3. Academic information
4. Attendance history
5. Fee history
6. Examination results
7. Documents
8. Activity history

Historical payment and attendance records should not disappear when a student leaves the school.

## **Module 3: Class and Academic Management**

The school should be able to configure its academic structure.

### **Features**

- Create academic year
- Create classes
- Create sections
- Add subjects
- Assign teachers
- Assign class teachers
- Manage school holidays
- Configure working days
- Manage academic terms

### **Example structure**

Class 1:

- Section A
- Section B
- Section C

Class 2:

- Section A
- Section B

Each section can have different teachers and student lists.

Academic years must be configurable because schools may follow different calendars.

## **Module 4: Attendance Management**

Attendance is one of the most frequently used features.

### **Teacher attendance workflow**

1. Teacher logs in.
2. Opens attendance.
3. Selects class.
4. Selects section.
5. Selects date.
6. Sees the student list.
7. Marks students present or absent.
8. Submits attendance.

### **Attendance statuses**

- Present
- Absent
- Late
- Excused

### **Features**

- Daily attendance
- Class-wise attendance
- Student attendance history
- Monthly attendance reports
- Attendance percentage
- Absent student list
- Attendance correction
- Parent absence notifications

### **Important rules**

- Prevent duplicate attendance entries.
- Only authorized users can change submitted attendance.
- Attendance corrections must include a reason.
- Keep a history of changes.
- Do not count configured holidays as ordinary working days.

## **Module 5: Fee Management**

This is one of the most important commercial features of SchoolOS.

### **Fee configuration**

Schools should be able to create their own fee categories.

Examples:

- Tuition fee
- Admission fee
- Examination fee
- Transport fee
- Library fee
- Activity fee
- Annual charges
- Other charges

### **Fee frequencies**

- Monthly
- Quarterly
- Half-yearly
- Annually
- One-time
- Custom schedule

### **Fee management features**

- Create fee structures
- Assign fee structures to classes
- Assign individual fee plans
- Set payment deadlines
- Apply discounts
- Apply scholarships
- Configure late fees
- Record partial payments
- Record full payments
- Generate receipts
- View outstanding balances
- View student fee history
- Refund payments
- Export collection reports

### **Payment methods**

- Cash
- UPI
- Bank transfer
- Cheque
- Card
- Online payment gateway

### **Fee collection workflow**

1. Accountant searches for a student.
2. Opens the student's fee account.
3. Checks pending fees.
4. Enters the amount received.
5. Selects payment method.
6. Confirms payment.
7. System generates a receipt.
8. Parent can access the receipt.

### **Receipt information**

Each receipt should contain:

- School name and logo
- Receipt number
- Student name
- Admission number
- Class and section
- Fee details
- Amount paid
- Payment method
- Transaction reference
- Payment date
- Accountant or collector information

### **Financial security**

Financial records must be carefully controlled.

- Use integer paise or fixed-precision decimal values for money.
- Do not silently overwrite completed payments.
- Use refunds or reversals with reasons.
- Generate unique receipt numbers.
- Prevent duplicate payment processing.
- Verify payment gateway webhooks on the server.
- Maintain transaction history.

## **Module 6: Examination Management**

Recommended for the second release.

### **Features**

- Create examination
- Configure examination types
- Add subjects
- Set maximum marks
- Enter student marks
- Calculate totals
- Configure grades
- Generate report cards
- Approve results
- Publish results

### **Examination types**

- Unit test
- Monthly test
- Half-yearly examination
- Annual examination
- Practical examination

### **Report cards**

A report card can include:

- Student details
- Class and section
- Subject-wise marks
- Maximum marks
- Obtained marks
- Grades
- Total marks
- Percentage
- Attendance summary
- Teacher remarks
- Principal signature area

Different schools may use different grading systems, so grading must be configurable.

## **Module 7: Timetable Management**

Features:

- Create periods
- Assign subjects
- Assign teachers
- Assign classrooms
- Create class timetables
- Create teacher timetables
- Detect scheduling conflicts
- Print timetables

A teacher should not accidentally be assigned to two different classes at the same time.

## **Module 8: Homework and Assignments**

Features:

- Teacher creates homework
- Select class and section
- Select subject
- Add instructions
- Attach files
- Set submission deadline
- Parents and students view homework
- Track submission status, if online submissions are supported later

## **Module 9: Parent Portal**

Parents should have a simple mobile-friendly dashboard.

### **Parent features**

- View children
- View attendance
- View fee balance
- View payment history
- Download receipts
- View school announcements
- View homework
- View examination results
- View timetable
- Update permitted contact information

Parents should only access children linked to their accounts.

## **Module 10: Teacher Portal**

Teachers should be able to:

- View assigned classes
- View student lists
- Mark attendance
- View timetable
- Create homework
- Enter marks when authorized
- View announcements
- Access permitted student information

Teachers should not automatically receive access to every student's financial information.

## **Module 11: Communication and Notifications**

School communication should be centralized.

### **Notification channels**

- In-app notifications
- Email
- WhatsApp Business Platform
- SMS

### **Example notifications**

**Attendance notification**

"Your child was marked absent today."

**Fee notification**

"Your child's monthly tuition fee is pending."

**Examination notification**

"Annual examination results have been published."

**Announcement**

"School will remain closed tomorrow due to a public holiday."

Use official WhatsApp Business services or authorized providers. Avoid unofficial automation that could expose school information or get accounts banned.

## **Module 12: Reports and Analytics**

### **Student reports**

- Total students
- Class-wise student count
- New admissions
- Transferred students
- Archived students

### **Attendance reports**

- Daily attendance
- Monthly attendance
- Student attendance percentage
- Class-wise attendance

### **Financial reports**

- Daily collection
- Monthly collection
- Outstanding fees
- Student fee ledger
- Class-wise fee collection
- Payment method summary
- Refund report

### **Academic reports**

- Examination results
- Subject-wise performance
- Class performance
- Grade distribution

# **4. User Roles and Permissions**

Different users should have different access rights.

| Role | Permissions |
| --- | --- |
| SaaS super admin | Manage platform and schools |
| School owner | Manage school and view all school operations |
| Principal | Manage academic and administrative activities |
| Administrator | Manage students and daily operations |
| Accountant | Manage fees and payments |
| Teacher | Manage assigned classes |
| Class teacher | Manage assigned class activities |
| Parent | View linked children |
| Student | View permitted personal academic information |

Permissions should be configurable.

Examples:

- `students.view`
- `students.create`
- `students.update`
- `attendance.take`
- `attendance.correct`
- `fees.collect`
- `fees.refund`
- `fees.configure`
- `marks.enter`
- `results.publish`
- `notices.publish`
- `reports.export`
- `settings.manage`

Authorization must happen on the server, not just by hiding buttons in the interface.

# **5. SaaS Architecture**

SchoolOS should be a multi-tenant SaaS application.

## **What does multi-tenant mean?**

Multiple schools use the same software platform, but each school has its own private data.

Example:

- School A uses SchoolOS.
- School B uses SchoolOS.
- School C uses SchoolOS.

School A must never be able to access School B's students, fees, or records.

Each school receives its own workspace.

## **Main architecture**

```plaintext
Users
  |
Web Application
  |
Authentication
  |
School and Role Verification
  |
Backend API
  |
Business Logic
  |
PostgreSQL Database
  |
Background Jobs
  |
Notifications and Integrations
```

# **6. Recommended Technology Stack**

| Component | Technology |
| --- | --- |
| Frontend | Next.js |
| Programming language | TypeScript |
| Styling | Tailwind CSS |
| UI components | shadcn/ui |
| Backend | Next.js API routes or NestJS |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| ORM | Prisma or Drizzle |
| File storage | Supabase Storage or S3 |
| Payment gateway | Razorpay or another supported provider |
| Notifications | WhatsApp Business Platform |
| Hosting | Vercel or a suitable cloud server |
| Background jobs | Redis and BullMQ when required |

### **Recommended starting stack**

For the first version:

- Next.js
- TypeScript
- Tailwind CSS
- Supabase
- PostgreSQL
- Supabase Auth
- Supabase Storage

This avoids building every infrastructure component from scratch.

Choose one ORM if you need one. Do not add multiple ORMs because apparently software projects enjoy collecting dependencies.

# **7. Database Design**

The database is the foundation of the product.

## **Main tables**

### **Tenant and user tables**

- schools
- users
- school_memberships
- roles
- permissions
- role_permissions
- membership_roles
- audit_logs
- subscriptions
- subscription_plans

### **Academic tables**

- academic_years
- terms
- classes
- sections
- subjects
- class_subjects
- teacher_assignments
- school_calendar_days

### **Student tables**

- students
- guardians
- student_guardians
- enrolments
- student_documents
- staff

### **Attendance tables**

- attendance_sessions
- attendance_records
- attendance_change_logs

### **Fee tables**

- fee_heads
- fee_structures
- fee_structure_items
- student_fee_assignments
- fee_invoices
- fee_invoice_items
- payments
- payment_allocations
- refunds
- payment_gateway_events

### **Examination tables**

- exam_types
- exams
- exam_subjects
- marks
- grading_schemes
- report_cards

### **Communication tables**

- notices
- notice_audiences
- notifications
- notification_deliveries
- notification_preferences

### **Future modules**

- timetable_periods
- timetable_entries
- homework
- homework_attachments
- transport_routes
- vehicles
- student_transport_assignments
- library_books
- book_loans

## **Database rules**

- Use UUID primary keys.
- Add `school_id` to school-owned records.
- Add timestamps.
- Use foreign keys.
- Use unique constraints.
- Create indexes for common searches.
- Maintain audit logs.
- Use database transactions for payments.
- Protect tenant data using Row Level Security and backend authorization.
- Archive records rather than deleting important history.

# **8. API Structure**

Use a versioned API.

Base path:

`/api/v1`

## **Authentication**

- `POST /auth/login`
- `POST /auth/logout`
- `POST /auth/forgot-password`
- `GET /me`

## **Students**

- `GET /students`
- `POST /students`
- `GET /students/:id`
- `PATCH /students/:id`
- `POST /students/:id/archive`
- `POST /students/import`

## **Attendance**

- `GET /attendance`
- `POST /attendance/sessions`
- `PUT /attendance/sessions/:id/records`
- `POST /attendance/records/:id/corrections`

## **Fees**

- `GET /fees/invoices`
- `POST /fees/invoices`
- `GET /fees/students/:studentId/ledger`
- `POST /fees/payments`
- `GET /fees/payments/:id`
- `POST /fees/payments/:id/refunds`

## **Examinations**

- `GET /exams`
- `POST /exams`
- `POST /exams/:id/marks`
- `POST /exams/:id/approve`
- `POST /exams/:id/publish`

## **Notifications**

- `GET /notices`
- `POST /notices`
- `POST /notices/:id/publish`

All API endpoints must validate permissions and tenant ownership.

# **9. Interface Design**

The product should look modern, clean, and professional.

## **Design direction**

- Navy or dark slate navigation
- White or light neutral backgrounds
- Restrained accent color
- Clear typography
- Simple icons
- Consistent spacing
- Responsive tables
- Mobile-friendly forms

## **Main navigation**

```plaintext
Dashboard

Students
  All Students
  Add Student
  Admissions
  Archived Students

Academics
  Academic Years
  Classes
  Sections
  Subjects
  Calendar

Attendance
  Take Attendance
  Attendance Reports

Fees
  Fee Structure
  Collect Fees
  Payments
  Outstanding Fees
  Fee Reports

Staff
Examinations
Timetable
Homework
Notices
Reports
Settings
```

Only show modules enabled for the school.

# **10. AI Features**

AI should be introduced after the core platform works reliably.

Potential features:

### **AI notice generator**

Administrator enters:

"Write a notice about school being closed tomorrow."

AI drafts a professional notice.

The administrator reviews and approves it before publishing.

### **AI attendance summaries**

AI summarizes attendance patterns for authorized staff.

### **AI performance summaries**

AI helps teachers summarize class performance based on approved data.

### **AI question generation**

Teachers enter a topic and receive suggested practice questions.

### **AI document extraction**

AI extracts information from uploaded admission documents for human verification.

## **AI restrictions**

AI must never independently:

- Change student attendance.
- Calculate or modify payments.
- Decide examination marks.
- Decide student promotions.
- Make disciplinary decisions.

AI features must respect permissions and student-data privacy.

AI API usage also costs money, so budget for it rather than assuming the robots work for free.

# **11. SaaS Pricing Model**

These are initial pricing hypotheses, not verified market prices.

| Plan | Monthly price | Student limit |
| --- | --- | --- |
| Starter | ₹799 | Up to 100 |
| Growth | ₹1,999 | Up to 500 |
| Pro | ₹4,999 | Up to 2,000 |
| Enterprise | Custom | Custom |

## **Possible add-ons**

- Assisted onboarding
- Student data import
- Additional storage
- WhatsApp messaging
- SMS messaging
- Extra campuses
- Custom reports
- Staff training
- Priority support

You should validate these prices with school owners before finalizing them.

# **12. Admin Panel for Your SaaS Business**

Remember that you are building a SaaS company, not just a school application.

You also need your own platform administration dashboard.

## **Super admin features**

- View all registered schools
- Create or deactivate school accounts
- Manage subscriptions
- View subscription status
- Manage pricing plans
- View platform usage
- Manage support requests
- View system health
- Manage feature access
- Review platform audit logs

## **Subscription management**

Each school should have:

- Subscription plan
- Billing cycle
- Start date
- Renewal date
- Subscription status
- Student limit
- Storage limit
- Enabled modules

Possible statuses:

- Trial
- Active
- Past due
- Suspended
- Cancelled

Schools should receive appropriate notice before suspension or cancellation.

# **13. Security and Privacy**

Student information is sensitive, particularly because much of it concerns children.

Essential security measures:

- HTTPS
- Secure authentication
- Role-based access
- Tenant isolation
- Database access policies
- Audit logs
- Encrypted storage
- Private document links
- Secure password recovery
- Rate limiting
- Database backups
- Tested restoration procedures
- Separate development and production environments

## **Privacy requirements**

- Collect only necessary information.
- Restrict staff access.
- Protect guardian contact details.
- Define retention policies.
- Provide appropriate notices and consent workflows.
- Do not sell student information.
- Do not use identifiable student data to train AI models.
- Allow schools to export their records.
- Define data handling when subscriptions end.

Obtain legal review for applicable Indian privacy and child-data requirements, including the Digital Personal Data Protection framework and applicable rules.

# **14. Development Roadmap**

## **Phase 1: Foundation**

Build:

- Authentication
- School registration
- Multi-tenant architecture
- User roles
- Permissions
- Dashboard layout
- School settings

## **Phase 2: Student Management**

Build:

- Student registration
- Guardian management
- Class management
- Section management
- Student profiles
- Student search
- Excel import

## **Phase 3: Attendance**

Build:

- Daily attendance
- Class-wise attendance
- Attendance history
- Attendance corrections
- Attendance reports

## **Phase 4: Fees**

Build:

- Fee categories
- Fee structures
- Fee assignments
- Fee invoices
- Payment collection
- Receipts
- Outstanding balance
- Financial reports

## **Phase 5: Parent Portal**

Build:

- Parent authentication
- Child linking
- Attendance visibility
- Fee visibility
- Receipt downloads
- Notices

## **Phase 6: Communication**

Build:

- School notices
- In-app notifications
- Email notifications
- WhatsApp integration

## **Phase 7: Exams and Academics**

Build:

- Examination management
- Marks entry
- Grade configuration
- Report cards
- Timetable
- Homework

## **Phase 8: Pilot Launch**

- Test with real schools.
- Train staff.
- Collect feedback.
- Fix errors.
- Improve usability.
- Validate pricing.
- Convert pilot schools into paying customers.

# **15. Testing Requirements**

Before launching, test:

### **Student management**

- Add student.
- Edit student.
- Add multiple guardians.
- Search student.
- Archive student.

### **Attendance**

- Submit attendance.
- Prevent duplicate entries.
- Correct attendance with a reason.
- Generate reports.

### **Fees**

- Create fee invoice.
- Collect full payment.
- Collect partial payment.
- Generate receipt.
- Process refund.
- Prevent duplicate transactions.
- Verify outstanding balances.

### **Permissions**

- Teacher cannot access unauthorized classes.
- Parent cannot access another family's records.
- Accountant cannot access unauthorized settings.
- School A cannot access School B data.

### **Reliability**

- Database backups work.
- Database restoration works.
- Payment records remain consistent.
- Failed notifications do not corrupt core records.

# **16. Business Development Strategy**

## **Step 1: Research**

Talk to at least 10 school owners, principals, and accountants.

Understand:

- How admissions work.
- How attendance is recorded.
- How fees are collected.
- How parents receive updates.
- What software they currently use.
- What problems they face.
- How much they are willing to pay.

## **Step 2: Prototype**

Create a working demonstration with fictional data.

Show:

1. Student registration.
2. Attendance.
3. Fee collection.
4. Receipt generation.
5. Parent portal.
6. School reports.

## **Step 3: Pilot**

Find 2–3 schools willing to test the platform.

Provide:

- Setup
- Data import
- Staff training
- Support
- Feedback collection

## **Step 4: Paid launch**

After improving the product:

- Convert pilot schools into customers.
- Offer annual subscriptions.
- Build local school partnerships.
- Collect testimonials with permission.
- Create demonstrations and case studies.

# **17. Key Product Metrics**

Track:

### **Product usage**

- Registered schools
- Active schools
- Active teachers
- Active parents
- Attendance submissions
- Fee transactions
- Notices published

### **Business metrics**

- Monthly recurring revenue
- Average revenue per school
- Customer acquisition cost
- Subscription renewal rate
- Monthly churn
- Pilot-to-paid conversion

### **Reliability metrics**

- Application uptime
- Failed transactions
- Notification delivery rate
- Error rate
- Backup success
- Support response time

# **18. Main Risks**

| Risk | Solution |
| --- | --- |
| Schools resist new software | Provide training and simple onboarding |
| Teachers find it difficult | Observe teachers and simplify workflows |
| Incorrect fee calculations | Automated tests and transaction controls |
| Data privacy problems | Strong access controls and tenant isolation |
| Messaging becomes expensive | Usage limits and separate billing |
| Too many features | Maintain a strict MVP scope |
| Poor internet connectivity | Optimize pages for slower connections |
| Schools refuse to pay | Validate pricing with paid pilots |
| Data migration problems | Provide import templates and validation |

# **19. What You Should Actually Build First**

Do not try to build every module at once.

Your first release should contain these five major capabilities:

1. Student and guardian management
2. Daily attendance
3. Fee management
4. Parent communication
5. Basic reports

The recommended implementation order:

1. Authentication and school setup
2. Roles and permissions
3. Academic structure
4. Student management
5. Attendance
6. Fee management
7. Parent portal
8. Notices
9. Reports
10. Pilot testing

Once these features work reliably in real schools, expand into examinations, timetables, homework, transport, and other modules.

# **20. Final Product Definition**

**SchoolOS is a multi-tenant school management SaaS platform designed to simplify school administration.**

It provides:

- A school owner dashboard.
- An administrator dashboard.
- An accountant dashboard.
- A teacher portal.
- A parent portal.
- Student management.
- Attendance management.
- Fee management.
- Examination management.
- Communication tools.
- Reports and analytics.
- SaaS subscription management.

Its primary objective is to help schools replace fragmented manual processes with one secure, reliable, and affordable platform.

**The most important first milestone is getting one real school to use SchoolOS for student records, attendance, fee collection, and parent communication successfully.**

That is the foundation of the business. The rest is expansion.
